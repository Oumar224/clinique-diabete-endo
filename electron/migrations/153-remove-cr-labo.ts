import { type Kysely, sql } from 'kysely'

/**
 * Migration 153 — Retrait du type de document « Compte rendu de laboratoire ».
 *
 * Le type CR_LABO n'est plus proposé à la création : il est désactivé
 * (suppression logique), les documents historiques et leurs types restent
 * lisibles. Idempotente et réversible.
 */
export const CR_LABO_CODE = 'CR_LABO'

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    UPDATE clinical_document_types SET is_active = 0 WHERE code = ${CR_LABO_CODE}
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    UPDATE clinical_document_types SET is_active = 1 WHERE code = ${CR_LABO_CODE}
  `.execute(db)
}
