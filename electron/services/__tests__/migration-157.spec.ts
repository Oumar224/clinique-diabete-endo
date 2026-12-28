import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up157, down as down157 } from '../../migrations/157-document-attachment-size'

describe('Migration 157 — taille d’affichage des pièces jointes', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m157-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`CREATE TABLE patient_clinical_documents (id TEXT PRIMARY KEY)`.execute(db)
    await sql`INSERT INTO patient_clinical_documents (id) VALUES ('doc-1')`.execute(db)
    await sql`CREATE TABLE document_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id TEXT NOT NULL REFERENCES patient_clinical_documents(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT,
      file_size INTEGER CHECK (file_size >= 0),
      file_data TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`.execute(db)
    await sql`CREATE INDEX idx_document_attachments_document_id ON document_attachments (document_id)`.execute(db)
    await sql`INSERT INTO document_attachments (document_id, display_name, file_name, mime_type, file_size, file_data, description)
      VALUES ('doc-1', 'Photo fictive', 'photo.png', 'image/png', 12, 'data:image/png;base64,AAAA', 'Description')`.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function columns(): Promise<string[]> {
    const r = await sql<{ name: string }>`SELECT name FROM pragma_table_info('document_attachments')`.execute(db)
    return r.rows.map((c) => c.name)
  }

  it('ajoute size_percent (défaut 100), conserve les données, est idempotente et réversible', async () => {
    await up157(db)
    expect(await columns()).toContain('size_percent')
    let row = await sql<{ size_percent: number; display_name: string; description: string }>`
      SELECT size_percent, display_name, description FROM document_attachments WHERE id = 1
    `.execute(db)
    expect(row.rows[0]).toMatchObject({ size_percent: 100, display_name: 'Photo fictive', description: 'Description' })

    await sql`UPDATE document_attachments SET size_percent = 50 WHERE id = 1`.execute(db)
    await expect(sql`UPDATE document_attachments SET size_percent = 5 WHERE id = 1`.execute(db)).rejects.toThrow()
    await up157(db)
    row = await sql`SELECT size_percent FROM document_attachments WHERE id = 1`.execute(db)
    expect(row.rows[0].size_percent).toBe(50)

    await down157(db)
    expect(await columns()).not.toContain('size_percent')
    const afterDown = await sql<{ display_name: string; file_data: string }>`
      SELECT display_name, file_data FROM document_attachments WHERE id = 1
    `.execute(db)
    expect(afterDown.rows[0]).toMatchObject({ display_name: 'Photo fictive', file_data: 'data:image/png;base64,AAAA' })

    await down157(db)
    expect(await columns()).not.toContain('size_percent')
  })
})
