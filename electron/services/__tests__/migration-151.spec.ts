import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up148, down as down148 } from '../../migrations/151-rename-diabete-report-labels'

describe('Migration 151 — renommage CRH/CRC diabète', () => {
  let db: Kysely<any>
  let dir: string
  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m151-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, label TEXT NOT NULL)
    `.execute(db)
  })
  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })
  async function labelOf(code: string): Promise<string> {
    const r = await sql<{ label: string }>`SELECT label FROM clinical_document_types WHERE code = ${code}`.execute(db)
    return r.rows[0].label
  }
  it('renomme CRH_DIABETE et CRC_DIABETE sans toucher aux autres types, down réversible', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, label) VALUES
        ('1', 'CRH_DIABETE', 'Compte-Rendu d''Hospitalisation'),
        ('2', 'CRC_DIABETE', 'Compte Rendu de Consultation'),
        ('3', 'CRH_CARDIO', 'Compte-Rendu d’Hospitalisation — Cardiologie')
    `.execute(db)
    await up148(db)
    expect(await labelOf('CRH_DIABETE')).toBe('Compte-Rendu d’Hospitalisation — Diabéto')
    expect(await labelOf('CRC_DIABETE')).toBe('Compte Rendu de Consultation — Diabéto')
    expect(await labelOf('CRH_CARDIO')).toBe('Compte-Rendu d’Hospitalisation — Cardiologie')
    await up148(db) // idempotente
    expect(await labelOf('CRH_DIABETE')).toBe('Compte-Rendu d’Hospitalisation — Diabéto')
    await down148(db)
    expect(await labelOf('CRH_DIABETE')).toBe("Compte-Rendu d'Hospitalisation")
    expect(await labelOf('CRC_DIABETE')).toBe('Compte Rendu de Consultation')
  })
})

