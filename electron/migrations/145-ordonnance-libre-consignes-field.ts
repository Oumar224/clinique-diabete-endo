import { type Kysely, sql } from 'kysely'

/**
 * Migration 145 — Ordonnance Libre : ajout du champ « Consignes » (texte formaté).
 *
 * Ajoute une section « Consignes » avec le champ `consignes` (textarea rendu
 * en éditeur riche) à la fin de l'onglet Ordonnance du schéma v2 stocké.
 * Préserve le reste du schéma et n'ajoute rien si le champ existe déjà.
 */

const CODE = 'ORDONNANCE_LIBRE'
const CONSIGNES_SECTION = {
  key: 'consignesSection',
  title: 'Consignes',
  fields: [{ key: 'consignes', label: 'Consignes', type: 'textarea' }],
}

function hasConsignesField(schema: Record<string, any>): boolean {
  if (!Array.isArray(schema.tabs)) return false
  return schema.tabs.some((tab: any) =>
    Array.isArray(tab?.sections) && tab.sections.some((section: any) =>
      Array.isArray(section?.fields) && section.fields.some((field: any) => field?.key === 'consignes'),
    ),
  )
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const { rows } = await sql<{ id: string; form_schema: string | null }>`
    SELECT id, form_schema FROM clinical_document_types WHERE code = ${CODE}
  `.execute(db)
  const row = rows[0]
  if (!row?.form_schema) return
  let parsed: unknown
  try { parsed = JSON.parse(row.form_schema) } catch { return }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
  const schema = parsed as Record<string, any>
  if (schema.version !== 2 || hasConsignesField(schema)) return

  if (!Array.isArray(schema.tabs)) schema.tabs = []
  let target = schema.tabs.find((tab: any) => tab && tab.key === 'ordonnance')
  if (!target) target = schema.tabs.find((tab: any) => Array.isArray(tab?.sections))
  if (!target) {
    target = { key: 'ordonnance', title: 'Ordonnance', sections: [] }
    schema.tabs.push(target)
  }
  if (!Array.isArray(target.sections)) target.sections = []
  target.sections.push({ ...CONSIGNES_SECTION, fields: CONSIGNES_SECTION.fields.map((f) => ({ ...f })) })

  const serialized = JSON.stringify(schema)
  await sql`
    UPDATE clinical_document_types SET form_schema = ${serialized} WHERE id = ${row.id}
  `.execute(db)
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // Le champ retiré n'est pas rétrogradé (les valeurs restent dans form_data).
}

