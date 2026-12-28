import { type Kysely, sql } from 'kysely'
import { PROTOCOLE_INSULINE_UNIFIED_SCHEMA } from './blank-form-schemas/protocole-insuline'
import { PROTOCOLE_INSULINE_LENTE_SCHEMA, PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA } from './blank-form-schemas/protocoles'

/**
 * Migration 149 — Protocole insulinothérapie unifié.
 *
 * Fusionne les deux documents historiques LENTE / SEMI-LENTE en un seul type
 * « Protocole insulinothérapie » (code protocole-insuline), disponible en
 * consultation et hospitalisation. Les documents existants sont réaffectés au
 * nouveau type en conservant leur typeInsuline ; les anciens types sont retirés.
 * Idempotente et réversible (down recrée les anciens types et répartit les documents).
 */

export const PROTOCOLE_UNIFIED_ID = 'b1000000-0000-4000-8000-000000000009'
export const PROTOCOLE_UNIFIED_CODE = 'protocole-insuline'
const NEW_LABEL = 'Protocole insulinothérapie'
const OLD_TYPES = [
  { id: 'b1000000-0000-4000-8000-000000000007', code: 'protocole-insuline-lente', label: 'Protocole insulinothérapie LENTE', defaultType: 'LENTE', schema: PROTOCOLE_INSULINE_LENTE_SCHEMA },
  { id: 'b1000000-0000-4000-8000-000000000008', code: 'protocole-insuline-semi-lente', label: 'Protocole insulinothérapie SEMI-LENTE', defaultType: 'SEMI-LENTE', schema: PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA },
] as const

const VALID_TYPES = new Set(['SEMI-LENTE', 'LENTE', 'FEMME ENCEINTE - LENTE', 'FEMME ENCEINTE - SEMI-LENTE'])

function toV2LegacySchema(legacy: { sections?: Array<{ key?: string; title?: string; fields?: unknown[] }> }) {
  const sections = (legacy.sections ?? []).map((s, i) => ({ key: s.key ?? ('section_' + i), title: s.title ?? ('Section ' + (i + 1)), fields: Array.isArray(s.fields) ? s.fields : [] }))
  const byKey = new Map(sections.map((s) => [s.key, s]))
  const identite = byKey.get('identite')
  const rest = sections.filter((s) => s.key !== 'identite')
  return {
    version: 2,
    tabs: [
      ...(identite ? [{ key: 'identite', title: 'Informations générales', sections: [identite] }] : []),
      { key: 'protocole', title: 'Protocole', sections: rest },
    ],
    customFields: [],
  }
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const existingNew = await sql<{ id: string }>`
    SELECT id FROM clinical_document_types WHERE code = ${PROTOCOLE_UNIFIED_CODE}
  `.execute(db)
  const newId = existingNew.rows[0]?.id ?? PROTOCOLE_UNIFIED_ID
  const schema = JSON.stringify(PROTOCOLE_INSULINE_UNIFIED_SCHEMA)
  if (!existingNew.rows[0]) {
    await sql`
      INSERT INTO clinical_document_types (id, code, label, description, form_schema, category, is_active, contact_types)
      VALUES (${newId}, ${PROTOCOLE_UNIFIED_CODE}, ${NEW_LABEL}, 'Protocole unifié d’insulinothérapie', ${schema}, 'protocole', 1, '["consultation","hospitalisation"]')
    `.execute(db)
  } else {
    await sql`
      UPDATE clinical_document_types
      SET label = ${NEW_LABEL}, form_schema = ${schema}, category = 'protocole', is_active = 1, contact_types = '["consultation","hospitalisation"]'
      WHERE id = ${newId}
    `.execute(db)
  }

  for (const oldType of OLD_TYPES) {
    const oldRows = await sql<{ id: string }>`
      SELECT id FROM clinical_document_types WHERE code = ${oldType.code}
    `.execute(db)
    for (const oldRow of oldRows.rows) {
      const docs = await sql<{ id: string; form_data: string | null }>`
        SELECT id, form_data FROM patient_clinical_documents WHERE document_type_id = ${oldRow.id}
      `.execute(db)
      for (const doc of docs.rows) {
        let formData: Record<string, any> = {}
        try {
          const parsed = doc.form_data ? JSON.parse(doc.form_data) : {}
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) formData = parsed
        } catch { formData = {} }
        if (typeof formData.typeInsuline !== 'string' || !VALID_TYPES.has(formData.typeInsuline)) {
          formData.typeInsuline = oldType.defaultType
        }
        await sql`
          UPDATE patient_clinical_documents
          SET document_type_id = ${newId}, form_data = ${JSON.stringify(formData)}
          WHERE id = ${doc.id}
        `.execute(db)
      }
      await sql`DELETE FROM clinical_document_types WHERE id = ${oldRow.id}`.execute(db)
    }
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const newRows = await sql<{ id: string }>`
    SELECT id FROM clinical_document_types WHERE code = ${PROTOCOLE_UNIFIED_CODE}
  `.execute(db)
  const newId = newRows.rows[0]?.id
  if (newId) {
    for (const oldType of OLD_TYPES) {
      const existingOld = await sql<{ id: string }>`
        SELECT id FROM clinical_document_types WHERE code = ${oldType.code}
      `.execute(db)
      const oldId = existingOld.rows[0]?.id ?? oldType.id
      if (!existingOld.rows[0]) {
        const legacySchema = JSON.stringify(toV2LegacySchema(oldType.schema as any))
        await sql`
          INSERT INTO clinical_document_types (id, code, label, description, form_schema, category, is_active, contact_types)
          VALUES (${oldId}, ${oldType.code}, ${oldType.label}, '', ${legacySchema}, 'protocole', 1, '["consultation"]')
        `.execute(db)
      }
      const docs = await sql<{ id: string; form_data: string | null }>`
        SELECT id, form_data FROM patient_clinical_documents WHERE document_type_id = ${newId}
      `.execute(db)
      for (const doc of docs.rows) {
        let formData: Record<string, any> = {}
        try {
          const parsed = doc.form_data ? JSON.parse(doc.form_data) : {}
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) formData = parsed
        } catch { formData = {} }
        const isSemi = String(formData.typeInsuline ?? '').includes('SEMI-LENTE')
        const targetType = isSemi ? 'SEMI-LENTE' : 'LENTE'
        if (oldType.defaultType !== targetType) continue
        await sql`UPDATE patient_clinical_documents SET document_type_id = ${oldId} WHERE id = ${doc.id}`.execute(db)
      }
    }
    const remaining = await sql<{ n: number }>`
      SELECT COUNT(*) AS n FROM patient_clinical_documents WHERE document_type_id = ${newId}
    `.execute(db)
    if (Number(remaining.rows[0]?.n ?? 0) === 0) {
      await sql`DELETE FROM clinical_document_types WHERE id = ${newId}`.execute(db)
    }
  }
}
