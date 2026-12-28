import { type Kysely, sql } from 'kysely'

/**
 * Migration 154 — Réalisateur des demandes d'examens.
 *
 * Ajoute `realized_by` sur `exam_requests` pour conserver l'utilisateur qui a
 * réalisé/validé la demande (imagerie, avis, laboratoire). Idempotente et
 * réversible.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  const cols = await sql<{ name: string }>`
    SELECT name FROM pragma_table_info('exam_requests') WHERE name = 'realized_by'
  `.execute(db)
  if (cols.rows.length === 0) {
    await sql`ALTER TABLE exam_requests ADD COLUMN realized_by INTEGER REFERENCES user(id)`.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const cols = await sql<{ name: string }>`
    SELECT name FROM pragma_table_info('exam_requests') WHERE name = 'realized_by'
  `.execute(db)
  if (cols.rows.length > 0) {
    await sql`ALTER TABLE exam_requests DROP COLUMN realized_by`.execute(db)
  }
}
