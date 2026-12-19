import { type Kysely, sql } from 'kysely'

/**
 * Migration 139 — Lot 7 : diffusion des documents (Email, WhatsApp Meta, SMS).
 *
 * - `document_delivery` : historique des envois (canal, destinataire, statut,
 *   identifiant fournisseur, erreur, pièce jointe, utilisateur) ;
 * - `app_settings` : configuration WhatsApp Cloud API / SMS (désactivées par défaut).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS document_delivery (
      id                   TEXT PRIMARY KEY,
      document_id          TEXT NOT NULL,
      document_title       TEXT,
      patient_id           INTEGER,
      channel              TEXT NOT NULL,
      recipient            TEXT NOT NULL,
      recipient_name       TEXT,
      subject              TEXT,
      message              TEXT,
      attachment_name      TEXT,
      status               TEXT NOT NULL DEFAULT 'pending',
      provider_message_id  TEXT,
      error_message        TEXT,
      created_by           INTEGER,
      created_by_name      TEXT,
      created_at           TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at              TEXT
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_document_delivery_doc ON document_delivery(document_id, created_at)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_document_delivery_status ON document_delivery(status)`.execute(db)

  const defaults: Array<[string, string]> = [
    ['whatsapp_enabled', '0'],
    ['whatsapp_phone_number_id', ''],
    ['whatsapp_access_token', ''],
    ['whatsapp_template_name', ''],
    ['whatsapp_template_language', 'fr'],
    ['whatsapp_api_version', 'v20.0'],
    ['whatsapp_default_country_code', ''],
    ['sms_enabled', '0'],
  ]
  for (const [key, value] of defaults) {
    await sql`
      INSERT OR IGNORE INTO app_settings (key, value) VALUES (${key}, ${value})
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS document_delivery`.execute(db)
  await sql`
    DELETE FROM app_settings WHERE key LIKE 'whatsapp_%' OR key = 'sms_enabled'
  `.execute(db)
}
