import { type Kysely, sql } from 'kysely'

async function hasSizeColumn(db: Kysely<unknown>): Promise<boolean> {
  const columns = await sql<{ name: string }>`
    SELECT name FROM pragma_table_info('document_attachments')
  `.execute(db)
  return columns.rows.some((c) => c.name === 'size_percent')
}

export async function up(db: Kysely<unknown>): Promise<void> {
  if (await hasSizeColumn(db)) return
  await sql`
    ALTER TABLE document_attachments
    ADD COLUMN size_percent INTEGER NOT NULL DEFAULT 100 CHECK (size_percent BETWEEN 10 AND 100)
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  if (!(await hasSizeColumn(db))) return
  await sql`PRAGMA foreign_keys = OFF`.execute(db)
  await sql`DROP TABLE IF EXISTS document_attachments_new`.execute(db)
  await sql`
    CREATE TABLE document_attachments_new (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id  TEXT    NOT NULL REFERENCES patient_clinical_documents(id) ON DELETE CASCADE,
      display_name TEXT    NOT NULL,
      file_name    TEXT    NOT NULL,
      mime_type    TEXT,
      file_size    INTEGER CHECK (file_size >= 0),
      file_data    TEXT    NOT NULL,
      description  TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)
  await sql`
    INSERT INTO document_attachments_new (
      id, document_id, display_name, file_name, mime_type, file_size, file_data, description, created_at
    )
    SELECT id, document_id, display_name, file_name, mime_type, file_size, file_data, description, created_at
    FROM document_attachments
  `.execute(db)
  await sql`DROP TABLE document_attachments`.execute(db)
  await sql`ALTER TABLE document_attachments_new RENAME TO document_attachments`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_document_attachments_document_id ON document_attachments (document_id)`.execute(db)
  await sql`PRAGMA foreign_keys = ON`.execute(db)
}
