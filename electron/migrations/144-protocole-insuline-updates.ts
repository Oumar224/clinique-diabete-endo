import { type Kysely, sql } from 'kysely'

/**
 * Migration 144 — Protocoles insulinothérapie (LENTE / SEMI-LENTE).
 *
 * - Insulatard : ajoute les champs matin + soir aux deux protocoles.
 * - Plage 0,80–1,00 → 0,80–1,09 (labels et libellés statiques).
 * - Ajoute le champ « Facteur de pondération » en tête de la grille.
 *
 * Le reste des schémas (personnalisations, customFields, hiddenTabs…) est
 * préservé ; les valeurs déjà saisies dans form_data ne sont pas modifiées.
 */

const PROTOCOL_CODES = ['protocole-insuline-lente', 'protocole-insuline-semi-lente']
const OLD_RANGE = '0,80–1,00'
const NEW_RANGE = '0,80–1,09'
const FACTOR_FIELD = { key: 'facteurPonderation', label: 'Facteur de pondération', type: 'number', layout: { width: 8 } }
const BASAL_FIELDS = [
  { key: 'insulatardMatin', label: 'Insulatard du matin', type: 'number', layout: { width: 12 } },
  { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } },
]

function replaceRangeLabel(value: unknown): unknown {
  return typeof value === 'string' && value.includes(OLD_RANGE)
    ? value.split(OLD_RANGE).join(NEW_RANGE)
    : value
}

function updateFields(fields: any[]): any[] {
  return fields.map((field) => {
    const next: any = { ...field }
    if (typeof next.label === 'string') next.label = replaceRangeLabel(next.label)
    if (typeof next.text === 'string') next.text = replaceRangeLabel(next.text)
    return next
  })
}

function ensureBasalFields(fields: any[]): any[] {
  const hasMatin = fields.some((f) => f?.key === 'insulatardMatin')
  const hasSoir = fields.some((f) => f?.key === 'insulatardSoir')
  const next = fields.map((f) => ({ ...f }))
  if (!hasMatin) {
    const soirIdx = next.findIndex((f) => f?.key === 'insulatardSoir')
    if (soirIdx >= 0) next.splice(soirIdx, 0, { ...BASAL_FIELDS[0] })
    else next.push({ ...BASAL_FIELDS[0] })
  }
  if (!hasSoir) next.push({ ...BASAL_FIELDS[1] })
  return next
}

function ensureFactorField(fields: any[]): any[] {
  if (fields.some((f) => f?.key === 'facteurPonderation')) return fields
  return [{ ...FACTOR_FIELD }, ...fields]
}

function patchProtocolSchema(input: Record<string, any>): Record<string, any> {
  if (!Array.isArray(input.tabs)) return input
  let changed = false
  const tabs = input.tabs.map((tab: any) => {
    if (!Array.isArray(tab?.sections)) return tab
    const sections = tab.sections.map((section: any) => {
      if (!Array.isArray(section?.fields)) return section
      let fields = updateFields(section.fields)
      const key = String(section?.key ?? '')
      const title = String(section?.title ?? '').toLowerCase()
      if (key === 'grille' || title.includes('grille')) fields = ensureFactorField(fields)
      if (key === 'basal' || title.includes('insulatard')) fields = ensureBasalFields(fields)
      if (JSON.stringify(fields) !== JSON.stringify(section.fields)) changed = true
      return fields === section.fields ? section : { ...section, fields }
    })
    if (JSON.stringify(sections) !== JSON.stringify(tab.sections)) changed = true
    return sections === tab.sections ? tab : { ...tab, sections }
  })
  if (!changed) return input
  return { ...input, tabs }
}

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const code of PROTOCOL_CODES) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    const row = rows[0]
    if (!row?.form_schema) continue
    let parsed: unknown
    try { parsed = JSON.parse(row.form_schema) } catch { continue }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    const schema = parsed as Record<string, any>
    if (schema.version !== 2) continue
    const next = patchProtocolSchema(schema)
    const serialized = JSON.stringify(next)
    if (serialized === JSON.stringify(parsed)) continue
    await sql`
      UPDATE clinical_document_types SET form_schema = ${serialized} WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // Les valeurs saisies restent dans form_data ; les schémas ne sont pas rétrogradés.
}

