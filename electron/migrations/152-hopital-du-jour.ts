import { type Kysely, sql } from 'kysely'

/**
 * Migration 152 — Hôpital Du Jour.
 *
 * - Renomme le type fiche-pratique-hdj « Fiche pratique HDJ » en « Hôpital Du Jour »
 *   (libellé + titres du schéma v2), sans changer son code technique.
 * - Désactive le type CR_HDJ « Compte rendu d’hospitalisation de jour » : il n'est
 *   plus proposé à la création, mais les documents existants restent lisibles.
 * Idempotente et réversible.
 */
export const HDJ_CODE = 'fiche-pratique-hdj'
export const CR_HDJ_CODE = 'CR_HDJ'
export const OLD_HDJ_LABEL = 'Fiche pratique HDJ'
export const NEW_HDJ_LABEL = 'Hôpital Du Jour'

function replaceExact(value: unknown, from: string, to: string): unknown {
  if (typeof value === 'string') return value === from ? to : value
  if (Array.isArray(value)) return value.map((item) => replaceExact(item, from, to))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = replaceExact(nested, from, to)
    }
    return out
  }
  return value
}

function renameSchemaTitles(raw: string | null | undefined, from: string, to: string): string | null | undefined {
  if (!raw) return raw
  try {
    return JSON.stringify(replaceExact(JSON.parse(raw), from, to))
  } catch {
    return raw
  }
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const rows = await sql<{ id: string; form_schema: string | null }>`
    SELECT id, form_schema FROM clinical_document_types WHERE code = ${HDJ_CODE}
  `.execute(db)
  for (const row of rows.rows) {
    const schema = renameSchemaTitles(row.form_schema, OLD_HDJ_LABEL, NEW_HDJ_LABEL)
    await sql`
      UPDATE clinical_document_types
      SET label = ${NEW_HDJ_LABEL}, form_schema = ${schema ?? row.form_schema}
      WHERE id = ${row.id}
    `.execute(db)
  }
  await sql`
    UPDATE clinical_document_types SET is_active = 0 WHERE code = ${CR_HDJ_CODE}
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const rows = await sql<{ id: string; form_schema: string | null }>`
    SELECT id, form_schema FROM clinical_document_types WHERE code = ${HDJ_CODE}
  `.execute(db)
  for (const row of rows.rows) {
    const schema = renameSchemaTitles(row.form_schema, NEW_HDJ_LABEL, OLD_HDJ_LABEL)
    await sql`
      UPDATE clinical_document_types
      SET label = ${OLD_HDJ_LABEL}, form_schema = ${schema ?? row.form_schema}
      WHERE id = ${row.id}
    `.execute(db)
  }
  await sql`
    UPDATE clinical_document_types SET is_active = 1 WHERE code = ${CR_HDJ_CODE}
  `.execute(db)
}
