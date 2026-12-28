import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up150, down as down150 } from '../../migrations/150-blank-documents-consultation-hospitalisation'

const BLANK_DOC_CODES = [
  'fiche-pratique-hdj',
  'fiche-reference-patient',
  'lettre-bilan-oph-cardio',
  'lettre-demande-avis',
  'ordo-groupes',
  'ordo-sortie',
  'protocole-insuline-lente',
  'protocole-insuline-semi-lente',
]

describe('Migration 150 — documents vierges en consultation et hospitalisation', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m150-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        contact_types TEXT NOT NULL DEFAULT '[]'
      )
    `.execute(db)

    await sql`
      INSERT INTO clinical_document_types (id, code, contact_types) VALUES
        ('1', 'fiche-pratique-hdj', '["consultation"]'),
        ('2', 'fiche-reference-patient', '["consultation"]'),
        ('3', 'lettre-bilan-oph-cardio', '["consultation"]'),
        ('4', 'lettre-demande-avis', '["consultation"]'),
        ('5', 'ordo-groupes', '["consultation"]'),
        ('6', 'ordo-sortie', '["consultation"]'),
        ('7', 'protocole-insuline-lente', '["consultation"]'),
        ('8', 'protocole-insuline-semi-lente', '[]'),
        ('9', 'CRH_DIABETE', '["hospitalisation"]'),
        ('10', 'CRC_DIABETE', '["consultation"]')
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function contactsOf(code: string): Promise<string[]> {
    const res = await sql<{ contact_types: string }>`
      SELECT contact_types FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return JSON.parse(res.rows[0].contact_types)
  }

  it('rend les 8 documents vierges disponibles en consultation et hospitalisation sans toucher aux autres types', async () => {
    await up150(db)

    for (const code of BLANK_DOC_CODES) {
      expect(await contactsOf(code)).toEqual(['consultation', 'hospitalisation'])
    }
    expect(await contactsOf('CRH_DIABETE')).toEqual(['hospitalisation'])
    expect(await contactsOf('CRC_DIABETE')).toEqual(['consultation'])
  })

  it('est idempotente et réversible vers consultation seule', async () => {
    await up150(db)
    const first = JSON.stringify(await contactsOf('fiche-pratique-hdj'))
    await up150(db)
    expect(JSON.stringify(await contactsOf('fiche-pratique-hdj'))).toBe(first)

    await down150(db)
    for (const code of BLANK_DOC_CODES) {
      expect(await contactsOf(code)).toEqual(['consultation'])
    }
    expect(await contactsOf('CRH_DIABETE')).toEqual(['hospitalisation'])
  })
})
