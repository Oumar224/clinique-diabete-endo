import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up151, down as down151 } from '../../migrations/151-rename-diabete-report-labels'

const COLUMNS = [
  'id', 'code', 'label', 'description', 'form_schema', 'category',
  'is_active', 'acte_id_declenche', 'created_at', 'contact_types', 'service_ids',
] as const

type DocumentTypeRow = Record<(typeof COLUMNS)[number], unknown>

describe('Migration 151 — renommage CRH/CRC diabète', () => {
  let db: Kysely<any>
  let dir: string
  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m151-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        description TEXT,
        form_schema TEXT NOT NULL DEFAULT '[]',
        category TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        acte_id_declenche INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        contact_types TEXT DEFAULT '[]',
        service_ids TEXT DEFAULT '[]'
      )
    `.execute(db)
  })
  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })
  async function rowOf(code: string): Promise<DocumentTypeRow> {
    const r = await sql<DocumentTypeRow>`
      SELECT id, code, label, description, form_schema, category, is_active,
             acte_id_declenche, created_at, contact_types, service_ids
      FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return r.rows[0]
  }
  it('renomme CRH_DIABETE et CRC_DIABETE sans toucher aux autres types ni aux autres champs, down réversible', async () => {
    await sql`
      INSERT INTO clinical_document_types
        (id, code, label, description, form_schema, category, is_active,
         acte_id_declenche, created_at, contact_types, service_ids)
      VALUES
        ('1', 'CRH_DIABETE', 'Compte-Rendu d''Hospitalisation', 'desc-crh',
         '{"version":2,"tabs":[{"key":"site"},{"key":"signer"}]}', 'hospitalization', 1,
         42, '2026-01-01 08:00:00', '["hospitalisation"]', '[7,8]'),
        ('2', 'CRC_DIABETE', 'Compte Rendu de Consultation', 'desc-crc',
         '{"version":2,"tabs":[{"key":"site"},{"key":"signer"}]}', 'consultation', 1,
         43, '2026-01-02 09:00:00', '["consultation"]', '[9]'),
        ('3', 'CRH_CARDIO', 'Compte-Rendu d’Hospitalisation — Cardiologie', 'desc-cardio',
         '{"version":2,"tabs":[{"key":"site"}]}', 'hospitalization', 0,
         NULL, '2026-01-03 10:00:00', '["hospitalisation"]', '[]')
    `.execute(db)

    const beforeCrh = await rowOf('CRH_DIABETE')
    const beforeCrc = await rowOf('CRC_DIABETE')
    const beforeCardio = await rowOf('CRH_CARDIO')

    await up151(db)
    const afterCrh = await rowOf('CRH_DIABETE')
    const afterCrc = await rowOf('CRC_DIABETE')
    const afterCardio = await rowOf('CRH_CARDIO')

    expect(afterCrh.label).toBe('Compte-Rendu d’Hospitalisation — Diabéto')
    expect(afterCrc.label).toBe('Compte Rendu de Consultation — Diabéto')
    expect(afterCardio).toEqual(beforeCardio)
    expect({ ...afterCrh, label: beforeCrh.label }).toEqual(beforeCrh)
    expect({ ...afterCrc, label: beforeCrc.label }).toEqual(beforeCrc)

    await up151(db) // idempotente
    const afterSecondUp = await rowOf('CRH_DIABETE')
    expect(afterSecondUp.label).toBe('Compte-Rendu d’Hospitalisation — Diabéto')
    expect({ ...afterSecondUp, label: beforeCrh.label }).toEqual(beforeCrh)

    await down151(db)
    expect(await rowOf('CRH_DIABETE')).toEqual(beforeCrh)
    expect(await rowOf('CRC_DIABETE')).toEqual(beforeCrc)
    expect(await rowOf('CRH_CARDIO')).toEqual(beforeCardio)
  })
})
