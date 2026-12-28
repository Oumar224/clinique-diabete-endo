import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up155, down as down155 } from '../../migrations/155-exam-request-remise-montants'

describe('Migration 155 — remise et montants de facture laboratoire', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m155-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE exam_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        montant REAL
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function cols(): Promise<string[]> {
    const r = await sql<{ name: string }>`SELECT name FROM pragma_table_info('exam_requests')`.execute(db)
    return r.rows.map((row) => row.name)
  }

  it('ajoute remise_pct et montant_brut, initialise le brut, idempotent et réversible', async () => {
    await sql`
      INSERT INTO exam_requests (type, montant) VALUES
        ('laboratoire', 25000), ('laboratoire', 0), ('laboratoire', NULL)
    `.execute(db)

    await up155(db)
    expect(await cols()).toEqual(expect.arrayContaining(['remise_pct', 'montant_brut']))
    const rows = await sql<{ montant: number | null; remise_pct: number; montant_brut: number | null }>`
      SELECT montant, remise_pct, montant_brut FROM exam_requests ORDER BY id
    `.execute(db)
    expect(rows.rows).toEqual([
      { montant: 25000, remise_pct: 0, montant_brut: 25000 },
      { montant: 0, remise_pct: 0, montant_brut: 0 },
      { montant: null, remise_pct: 0, montant_brut: null },
    ])

    await up155(db)
    await sql`UPDATE exam_requests SET montant_brut = 30000, remise_pct = 10 WHERE id = 1`.execute(db)
    await up155(db)
    const untouched = await sql<{ montant_brut: number; remise_pct: number }>`
      SELECT montant_brut, remise_pct FROM exam_requests WHERE id = 1
    `.execute(db)
    expect(untouched.rows[0]).toEqual({ montant_brut: 30000, remise_pct: 10 })

    await down155(db)
    expect(await cols()).not.toEqual(expect.arrayContaining(['remise_pct']))
    expect(await cols()).not.toEqual(expect.arrayContaining(['montant_brut']))
    const remaining = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM exam_requests`.execute(db)
    expect(Number(remaining.rows[0].n)).toBe(3)
  })
})
