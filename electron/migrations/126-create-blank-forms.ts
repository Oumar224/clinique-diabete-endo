import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_templates (
      id          TEXT PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      label       TEXT NOT NULL,
      description TEXT,
      category    TEXT NOT NULL CHECK(category IN ('fiche','lettre','ordonnance','protocole')),
      form_schema TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_documents (
      id          TEXT PRIMARY KEY,
      patient_id  TEXT NOT NULL REFERENCES patient(id),
      template_id TEXT NOT NULL REFERENCES blank_form_templates(id),
      form_data   TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','signed')),
      signed_at   TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_patient_id ON blank_form_documents(patient_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_template_id ON blank_form_documents(template_id)`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS blank_form_documents`.execute(db)
  await sql`DROP TABLE IF EXISTS blank_form_templates`.execute(db)
}
