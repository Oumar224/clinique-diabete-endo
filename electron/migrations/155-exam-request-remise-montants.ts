import { type Kysely, sql } from 'kysely'

/**
 * Migration 155 — Remise et montants de facture laboratoire.
 *
 * `exam_requests.montant` reste le montant net dû (après remise). On ajoute :
 *  - `remise_pct` : pourcentage de remise 0–100 (0 par défaut) ;
 *  - `montant_brut` : montant total avant remise, initialisé au montant existant.
 * Idempotente et réversible.
 */
async function columnExists(db: Kysely<unknown>, name: string): Promise<boolean> {
  const r = await sql<{ name: string }>`
    SELECT name FROM pragma_table_info('exam_requests') WHERE name = ${name}
  `.execute(db)
  return r.rows.length > 0
}

export async function up(db: Kysely<unknown>): Promise<void> {
  if (!(await columnExists(db, 'remise_pct'))) {
    await sql`ALTER TABLE exam_requests ADD COLUMN remise_pct REAL NOT NULL DEFAULT 0`.execute(db)
  }
  if (!(await columnExists(db, 'montant_brut'))) {
    await sql`ALTER TABLE exam_requests ADD COLUMN montant_brut REAL`.execute(db)
  }
  await sql`
    UPDATE exam_requests
    SET montant_brut = montant
    WHERE montant_brut IS NULL AND montant IS NOT NULL
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  if (await columnExists(db, 'montant_brut')) {
    await sql`ALTER TABLE exam_requests DROP COLUMN montant_brut`.execute(db)
  }
  if (await columnExists(db, 'remise_pct')) {
    await sql`ALTER TABLE exam_requests DROP COLUMN remise_pct`.execute(db)
  }
}
