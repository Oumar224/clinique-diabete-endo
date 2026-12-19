import { type Kysely, sql } from 'kysely'
import { addColumnIfMissing, tableHasColumn } from './lib/alter-column'

/**
 * Migration 132 — Matching automatique du type de document depuis le contact.
 *
 * Ajoute la colonne `service_ids` (JSON d'IDs de services) sur
 * `clinical_document_types`. Le résolveur CS/Hospi l'utilise pour prioriser le
 * type de document correspondant au service du contact.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await addColumnIfMissing(
    db,
    'clinical_document_types',
    'service_ids',
    "TEXT DEFAULT '[]'",
  )
}

export async function down(db: Kysely<unknown>): Promise<void> {
  if (!(await tableHasColumn(db, 'clinical_document_types', 'service_ids'))) return
  await sql`ALTER TABLE clinical_document_types DROP COLUMN service_ids`.execute(db)
}
