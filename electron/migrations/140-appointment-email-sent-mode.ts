import { type Kysely, sql } from 'kysely'

/**
 * Migration 140 — Ingestion des rendez-vous depuis les e-mails SORTANTS
 * (dossier « Éléments envoyés » / Sent) lorsque le formulaire WordPress
 * envoie l'e-mail au patient depuis la boîte de la clinique.
 *
 * - `appointment_email_source_mode` : 'inbox' (reçus) | 'sent' (envoyés) ;
 * - `appointment_email_subject_filter` : mots-clés d'objet (obligatoire en mode
 *   envoyés pour ne cibler que les messages du formulaire de contact).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT OR IGNORE INTO app_settings (key, value)
    VALUES ('appointment_email_source_mode', 'inbox')
  `.execute(db)
  await sql`
    INSERT OR IGNORE INTO app_settings (key, value)
    VALUES ('appointment_email_subject_filter', '')
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM app_settings
    WHERE key IN ('appointment_email_source_mode', 'appointment_email_subject_filter')
  `.execute(db)
}
