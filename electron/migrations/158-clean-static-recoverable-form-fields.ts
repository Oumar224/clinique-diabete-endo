import { type Kysely, sql } from 'kysely'

/**
 * Migration 158 — Retrait des champs statiques et récupérables des formulaires
 * des documents vierges.
 *
 * Ces informations sont désormais générées uniquement par les gabarits PDF
 * (identité patient, dates, HbA1c, consignes, signatures, textes statiques…).
 * Les valeurs déjà saisies dans form_data restent intactes.
 *
 * Idempotente : un schéma déjà nettoyé n'est pas modifié.
 */
const RECOVERABLE_KEYS: Record<string, Set<string>> = {
  'fiche-reference-patient': new Set([
    'recuLe', 'recuHeure', 'faitAConakryLe', 'faitHeure', 'medecin',
  ]),
  'lettre-bilan-oph-cardio': new Set(['hba1c', 'dateRealisee']),
  'ordo-groupes': new Set(['date']),
  'ordo-sortie': new Set(['date']),
}

const TARGET_CODES = new Set([
  'fiche-reference-patient',
  'lettre-bilan-oph-cardio',
  'lettre-demande-avis',
  'ordo-groupes',
  'ordo-sortie',
])

function shouldRemoveField(code: string, field: any): boolean {
  if (!field || typeof field !== 'object') return false
  const key = String(field.key ?? '')
  if (key.startsWith('section_')) return false
  if (field.type === 'static') return true
  return RECOVERABLE_KEYS[code]?.has(key) ?? false
}

function cleanFlatSchema(code: string, fields: any[]): any[] {
  const kept: any[] = []
  for (const field of fields) {
    const key = String(field?.key ?? '')
    if (key.startsWith('section_')) {
      kept.push(field)
      continue
    }
    if (shouldRemoveField(code, field)) continue
    kept.push(field)
  }
  // Retire les marqueurs de section devenus vides.
  const out: any[] = []
  for (let i = 0; i < kept.length; i++) {
    const field = kept[i]
    const key = String(field?.key ?? '')
    if (!key.startsWith('section_')) {
      out.push(field)
      continue
    }
    let hasContent = false
    for (let j = i + 1; j < kept.length; j++) {
      const nextKey = String(kept[j]?.key ?? '')
      if (nextKey.startsWith('section_')) break
      hasContent = true
      break
    }
    if (hasContent) out.push(field)
  }
  return out
}

function cleanV2Schema(code: string, schema: Record<string, any>): Record<string, any> {
  const next: Record<string, any> = { ...schema }
  if (Array.isArray(schema.tabs)) {
    const tabs: any[] = []
    for (const tab of schema.tabs) {
      if (!Array.isArray(tab?.sections)) {
        tabs.push(tab)
        continue
      }
      const sections: any[] = []
      for (const section of tab.sections) {
        const fields = Array.isArray(section?.fields) ? section.fields : null
        if (!fields) {
          sections.push(section)
          continue
        }
        const filtered = fields.filter((f: any) => !shouldRemoveField(code, f))
        if (fields.length > 0 && filtered.length === 0) continue
        sections.push({ ...section, fields: filtered })
      }
      if (tab.sections.length > 0 && sections.length === 0) continue
      tabs.push({ ...tab, sections })
    }
    next.tabs = tabs
  }
  if (Array.isArray(schema.customFields)) {
    next.customFields = schema.customFields.filter((f: any) => !shouldRemoveField(code, f))
  }
  return next
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const { rows } = await sql<{ id: string; code: string; form_schema: string | null }>`
    SELECT id, code, form_schema FROM clinical_document_types
    WHERE code IN ('fiche-reference-patient', 'lettre-bilan-oph-cardio', 'lettre-demande-avis', 'ordo-groupes', 'ordo-sortie')
  `.execute(db)

  for (const row of rows) {
    if (!TARGET_CODES.has(row.code) || !row.form_schema) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(row.form_schema)
    } catch {
      continue
    }
    let next: unknown
    if (Array.isArray(parsed)) {
      next = cleanFlatSchema(row.code, parsed)
    } else if (parsed && typeof parsed === 'object' && (parsed as Record<string, any>).version === 2) {
      next = cleanV2Schema(row.code, parsed as Record<string, any>)
    } else {
      continue
    }
    const before = JSON.stringify(parsed)
    const after = JSON.stringify(next)
    if (after === before) continue
    await sql`
      UPDATE clinical_document_types SET form_schema = ${after} WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // Les champs retirés ne sont pas restaurés ; les valeurs restent dans form_data.
}
