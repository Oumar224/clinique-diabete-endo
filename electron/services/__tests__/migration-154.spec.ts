import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up154, down as down154 } from '../../migrations/154-add-exam-request-realized-by'

describe('Migration 154 — réalisateur des demandes d’examens', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m154-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE user (
        id INTEGER PRIMARY KEY AUTOINCREMENT
      )
    `.execute(db)
    await sql`
      CREATE TABLE exam_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function hasColumn(): Promise<boolean> {
    const r = await sql<{ name: string }>`
      SELECT name FROM pragma_table_info('exam_requests') WHERE name = 'realized_by'
    `.execute(db)
    return r.rows.length > 0
  }

  it('ajoute realized_by de façon idempotente et réversible sans perdre les demandes', async () => {
    await sql`INSERT INTO exam_requests (type) VALUES ('laboratoire')`.execute(db)
    expect(await hasColumn()).toBe(false)

    await up154(db)
    expect(await hasColumn()).toBe(true)
    await up154(db)
    expect(await hasColumn()).toBe(true)
    const rows = await sql<{ id: number; type: string }>`SELECT id, type FROM exam_requests`.execute(db)
    expect(rows.rows).toHaveLength(1)
    expect(rows.rows[0].type).toBe('laboratoire')

    await down154(db)
    expect(await hasColumn()).toBe(false)
    await down154(db)
    expect(await hasColumn()).toBe(false)
  })
})
