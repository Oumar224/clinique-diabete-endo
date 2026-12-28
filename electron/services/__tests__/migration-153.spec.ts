import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up153, down as down153 } from '../../migrations/153-remove-cr-labo'

describe('Migration 153 — retrait CR_LABO', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m153-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      )
    `.execute(db)
    await sql`
      CREATE TABLE patient_clinical_documents (
        id TEXT PRIMARY KEY,
        document_type_id TEXT NOT NULL
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function activeOf(code: string): Promise<number> {
    const r = await sql<{ is_active: number }>`
      SELECT is_active FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return r.rows[0].is_active
  }

  it('désactive CR_LABO sans supprimer les documents existants, idempotent et réversible', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, label, is_active) VALUES
        ('labo', 'CR_LABO', 'Compte rendu de laboratoire', 1),
        ('crh', 'CRH_DIABETE', 'Compte-Rendu d’Hospitalisation — Diabéto', 1)
    `.execute(db)
    await sql`
      INSERT INTO patient_clinical_documents (id, document_type_id) VALUES ('doc-1', 'labo')
    `.execute(db)

    await up153(db)
    expect(await activeOf('CR_LABO')).toBe(0)
    expect(await activeOf('CRH_DIABETE')).toBe(1)
    const docs = await sql<{ id: string; document_type_id: string }>`
      SELECT id, document_type_id FROM patient_clinical_documents
    `.execute(db)
    expect(docs.rows).toEqual([{ id: 'doc-1', document_type_id: 'labo' }])

    await up153(db)
    expect(await activeOf('CR_LABO')).toBe(0)

    await down153(db)
    expect(await activeOf('CR_LABO')).toBe(1)
  })
})
