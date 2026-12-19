import { type Kysely, sql } from 'kysely'
import { addColumnIfMissing, tableHasColumn } from './lib/alter-column'

/**
 * Migration 137 — Lot 5 : ingestion des demandes de rendez-vous par e-mail
 * (formulaire de contact WordPress) et champs externes des rendez-vous.
 *
 * - `appointment` : `external_source`, `external_id`, `synced_at` (traçabilité
 *   et déduplication des RDV importés) ;
 * - `email_appointment_requests` : journal/déduplication des e-mails traités
 *   (statut, champs extraits, patient rapproché, rendez-vous créé, erreurs) ;
 * - `app_settings` : configuration IMAP (désactivée par défaut).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  for (const column of ['external_source', 'external_id', 'synced_at']) {
    await addColumnIfMissing(db, 'appointment', column, 'TEXT')
  }
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_appointment_external
    ON appointment(external_source, external_id)
    WHERE external_id IS NOT NULL
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS email_appointment_requests (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id          TEXT NOT NULL UNIQUE,
      sender              TEXT,
      subject             TEXT,
      received_at         TEXT,
      raw_excerpt         TEXT,
      extracted_name      TEXT,
      extracted_phone     TEXT,
      extracted_email     TEXT,
      extracted_date      TEXT,
      extracted_time      TEXT,
      extracted_motif     TEXT,
      matched_patient_id  INTEGER,
      appointment_id      INTEGER,
      status              TEXT NOT NULL DEFAULT 'pending_patient',
      error_message       TEXT,
      created_at          TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_email_req_status ON email_appointment_requests(status)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_email_req_created ON email_appointment_requests(created_at)`.execute(db)

  const defaults: Array<[string, string]> = [
    ['appointment_email_enabled', '0'],
    ['appointment_email_imap_host', ''],
    ['appointment_email_imap_port', '993'],
    ['appointment_email_imap_secure', '1'],
    ['appointment_email_imap_user', ''],
    ['appointment_email_imap_password', ''],
    ['appointment_email_imap_folder', 'INBOX'],
    ['appointment_email_poll_interval_minutes', '5'],
    ['appointment_email_sender_filter', ''],
    ['appointment_email_mark_read', '0'],
    ['appointment_email_last_poll_at', ''],
  ]
  for (const [key, value] of defaults) {
    await sql`
      INSERT OR IGNORE INTO app_settings (key, value) VALUES (${key}, ${value})
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS email_appointment_requests`.execute(db)
  await sql`DROP INDEX IF EXISTS idx_appointment_external`.execute(db)
  for (const column of ['external_source', 'external_id', 'synced_at']) {
    if (await tableHasColumn(db, 'appointment', column)) {
      await sql`ALTER TABLE appointment DROP COLUMN ${sql.ref(column)}`.execute(db)
    }
  }
  await sql`
    DELETE FROM app_settings WHERE key LIKE 'appointment_email_%'
  `.execute(db)
}
