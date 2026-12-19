import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS administrative_document_types (
      id          TEXT PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      label       TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS administrative_documents (
      id              TEXT PRIMARY KEY,
      document_number TEXT NOT NULL UNIQUE,
      type_code       TEXT REFERENCES administrative_document_types(code),
      subject         TEXT NOT NULL,
      body_html       TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','signed')),
      signed_at       TEXT,
      created_by      TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS idx_adm_doc_status ON administrative_documents(status)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_adm_doc_created_at ON administrative_documents(created_at)`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS administrative_documents`.execute(db)
  await sql`DROP TABLE IF EXISTS administrative_document_types`.execute(db)
}
