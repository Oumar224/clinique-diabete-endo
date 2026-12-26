import { type Kysely, sql } from 'kysely'

/**
 * Migration 141 — Diffusion des documents : copies (CC) pour le canal e-mail.
 *
 * Ajoute une colonne nullable `cc` à `document_delivery` (liste d'adresses
 * e-mail jointes par «, »). Les canaux WhatsApp / SMS l'ignorent.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE document_delivery ADD COLUMN cc TEXT`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE document_delivery DROP COLUMN cc`.execute(db)
}
