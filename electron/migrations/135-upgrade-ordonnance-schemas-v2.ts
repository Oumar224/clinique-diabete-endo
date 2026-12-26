import { type Kysely, sql } from 'kysely'
import { PROTOCOLE_INSULINE_LENTE_SCHEMA, PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA } from './blank-form-schemas/protocoles'
import { ORDO_GROUPES_SCHEMA, ORDO_SORTIE_SCHEMA } from './blank-form-schemas/ordonnances'

/**
 * Migration 135 — Lot 2 : schémas v2 des ordonnances / protocoles d'insuline.
 *
 * Convertit les schémas plats historiques (aplatis par la migration 130) en
 * schémas v2 structurés (onglets + sections) pour :
 * - `ordo-groupes`, `ordo-sortie` ;
 * - `protocole-insuline-lente`, `protocole-insuline-semi-lente`.
 *
 * Conversion uniquement si le schéma courant est vide ('[]') ou strictement
 * égal au schéma plat généré par la migration 130 : toute personnalisation
 * administrateur est préservée. `down()` restaure le schéma plat d'origine.
 */

interface LegacySection {
  key?: string
  title?: string
  fields?: any[]
}

interface LegacySchema {
  sections?: LegacySection[]
}

function flattenField(field: any): any {
  return {
    key: field.key,
    label: field.label ?? field.key,
    type: field.type ?? 'text',
    required: field.required ?? false,
    defaultValue: field.defaultValue ?? null,
    placeholder: field.placeholder ?? null,
    helpText: field.helpText ?? null,
    options: field.options ?? null,
    validators: field.validators ?? null,
    conditional: field.conditional ?? null,
    layout: field.layout ?? null,
    text: field.text ?? null,
    fields: Array.isArray(field.fields) ? field.fields.map(flattenField) : null,
  }
}

function flattenSchema(schema: LegacySchema): string {
  if (!Array.isArray(schema?.sections)) return '[]'
  const flat: any[] = []
  for (const section of schema.sections) {
    if (section?.title) {
      flat.push({
        key: `section_${section.key ?? flat.length}`,
        label: section.title,
        type: 'static',
        required: false,
        defaultValue: null,
        placeholder: null,
        helpText: null,
        options: null,
        validators: null,
        conditional: null,
        layout: null,
        text: section.title,
        fields: null,
      })
    }
    if (Array.isArray(section?.fields)) {
      for (const field of section.fields) flat.push(flattenField(field))
    }
  }
  return JSON.stringify(flat)
}

/** Regroupement en onglets (aligné sur `src/utils/document-sections.ts`). */
const TAB_GROUPS: Record<string, Array<{ key: string; title: string; sections: string[] }>> = {
  'ordo-groupes': [
    { key: 'identite', title: 'Informations générales', sections: ['identite'] },
    { key: 'ordonnance', title: 'Ordonnance', sections: ['medicaments', 'quantites', 'protocoleInsulinotherapie', 'insulatard'] },
  ],
  'ordo-sortie': [
    { key: 'identite', title: 'Informations générales', sections: ['identite'] },
    { key: 'ordonnance', title: 'Ordonnance', sections: ['listes'] },
    { key: 'cloture', title: 'Clôture', sections: ['suivi', 'signature'] },
  ],
  'protocole-insuline-lente': [
    { key: 'identite', title: 'Informations générales', sections: ['identite'] },
    { key: 'protocole', title: 'Protocole', sections: ['grille', 'basal', 'regles'] },
  ],
  'protocole-insuline-semi-lente': [
    { key: 'identite', title: 'Informations générales', sections: ['identite'] },
    { key: 'protocole', title: 'Protocole', sections: ['grille', 'basal', 'regles'] },
  ],
}

function toV2Schema(code: string, schema: LegacySchema): unknown {
  const allSections = (schema.sections ?? []).map((section, index) => ({
    key: section.key ?? `section_${index}`,
    title: section.title ?? `Section ${index + 1}`,
    fields: Array.isArray(section.fields) ? section.fields : [],
  }))
  const byKey = new Map(allSections.map(section => [section.key, section]))
  const groups = TAB_GROUPS[code]
  const usedKeys = new Set<string>()
  const tabs: Array<{ key: string; title: string; sections: typeof allSections }> = []

  for (const group of groups ?? []) {
    const grouped = group.sections
      .map(key => byKey.get(key))
      .filter((section): section is (typeof allSections)[number] => Boolean(section))
    if (grouped.length === 0) continue
    grouped.forEach(section => usedKeys.add(section.key))
    tabs.push({ key: group.key, title: group.title, sections: grouped })
  }
  const remaining = allSections.filter(section => !usedKeys.has(section.key))
  if (remaining.length > 0) {
    tabs.push({ key: 'autres', title: 'Autres informations', sections: remaining })
  }

  return { version: 2, tabs, customFields: [] }
}

const TARGETS: Array<{ code: string; schema: LegacySchema }> = [
  { code: 'ordo-groupes', schema: ORDO_GROUPES_SCHEMA as LegacySchema },
  { code: 'ordo-sortie', schema: ORDO_SORTIE_SCHEMA as LegacySchema },
  { code: 'protocole-insuline-lente', schema: PROTOCOLE_INSULINE_LENTE_SCHEMA as LegacySchema },
  { code: 'protocole-insuline-semi-lente', schema: PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA as LegacySchema },
]

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const target of TARGETS) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${target.code}
    `.execute(db)
    const row = rows[0]
    if (!row) continue
    const current = (row.form_schema ?? '').trim()
    const legacyFlat = flattenSchema(target.schema)
    const isEmpty = current === '' || current === '[]' || current === 'null'
    if (!isEmpty && current !== legacyFlat) continue // personnalisation préservée

    await sql`
      UPDATE clinical_document_types
      SET form_schema = ${JSON.stringify(toV2Schema(target.code, target.schema))}
      WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const target of TARGETS) {
    const v2 = JSON.stringify(toV2Schema(target.code, target.schema))
    const legacy = flattenSchema(target.schema)
    await sql`
      UPDATE clinical_document_types
      SET form_schema = ${legacy}
      WHERE code = ${target.code} AND form_schema = ${v2}
    `.execute(db)
  }
}
