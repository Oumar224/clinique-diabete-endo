import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up156, down as down156 } from '../../migrations/156-appointment-statuses'

describe('Migration 156 — statuts du planning', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m156-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`CREATE TABLE patient (id INTEGER PRIMARY KEY)`.execute(db)
    await sql`CREATE TABLE user (id INTEGER PRIMARY KEY)`.execute(db)
    await sql`CREATE TABLE services (id INTEGER PRIMARY KEY)`.execute(db)
    await sql`CREATE TABLE care_units (id INTEGER PRIMARY KEY)`.execute(db)
    await sql`INSERT INTO patient (id) VALUES (1)`.execute(db)
    await sql`CREATE TABLE appointment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patient(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      motif TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('confirmed','pending','cancelled','done')),
      medecin_id INTEGER REFERENCES user(id),
      service_id INTEGER REFERENCES services(id),
      care_unit_id INTEGER REFERENCES care_units(id),
      notes TEXT,
      automerge_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`.execute(db)
    await sql`INSERT INTO appointment (patient_id, date, time, motif, status, notes)
      VALUES (1, '2026-12-28', '09:00', 'Contrôle', 'confirmed', 'note fictive')`.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function ddl(): Promise<string> {
    const r = await sql<{ sql: string }>`
      SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'appointment'
    `.execute(db)
    return r.rows[0]?.sql ?? ''
  }

  it('autorise les nouveaux statuts, conserve les données, est idempotente et réversible', async () => {
    await expect(sql`UPDATE appointment SET status = 'blocked' WHERE id = 1`.execute(db)).rejects.toThrow()

    await up156(db)
    expect(await ddl()).toContain("'blocked'")
    for (const status of ['blocked', 'waitlisted', 'postponed', 'rescheduled']) {
      await sql`UPDATE appointment SET status = ${status} WHERE id = 1`.execute(db)
      const row = await sql<{ status: string; motif: string; notes: string }>`
        SELECT status, motif, notes FROM appointment WHERE id = 1
      `.execute(db)
      expect(row.rows[0]).toMatchObject({ status, motif: 'Contrôle', notes: 'note fictive' })
    }

    await up156(db)
    const afterSecondUp = await sql<{ status: string }>`SELECT status FROM appointment WHERE id = 1`.execute(db)
    expect(afterSecondUp.rows[0]?.status).toBe('rescheduled')

    await down156(db)
    expect(await ddl()).not.toContain("'blocked'")
    const afterDown = await sql<{ status: string; motif: string; notes: string }>`
      SELECT status, motif, notes FROM appointment WHERE id = 1
    `.execute(db)
    expect(afterDown.rows[0]).toMatchObject({ status: 'pending', motif: 'Contrôle', notes: 'note fictive' })
    await expect(sql`UPDATE appointment SET status = 'blocked' WHERE id = 1`.execute(db)).rejects.toThrow()

    await down156(db)
    const afterSecondDown = await sql<{ status: string }>`SELECT status FROM appointment WHERE id = 1`.execute(db)
    expect(afterSecondDown.rows[0]?.status).toBe('pending')
  })
})
