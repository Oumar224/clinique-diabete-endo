import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import {
  up as up133,
} from '../../migrations/133-seed-clinical-form-schemas'
import {
  up as up142,
  down as down142,
} from '../../migrations/142-crc-hide-fiche-diabete'

describe('Migration 142 — CRC masque la fiche diabète', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m142-'))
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
        contact_types TEXT NOT NULL DEFAULT '[]',
        service_ids TEXT NOT NULL DEFAULT '[]',
        created_at TEXT DEFAULT (datetime('now'))
      )
    `.execute(db)
    // Requis par up133 (findServiceId interroge `services`), pas un simple
    // copier-coller du spec 133.
    await sql`
      CREATE TABLE services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        code TEXT
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function insertType(id: string, code: string, formSchema: string) {
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES (${id}, ${code}, ${code}, ${formSchema}, 'consultation')
    `.execute(db)
  }

  async function schemaOf(code: string): Promise<any> {
    const res = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return JSON.parse(res.rows[0].form_schema)
  }

  it('met à jour les schémas CRC existants : fiche diabète masquée, évolution visible', async () => {
    // État antérieur à 141/142 : base CRC sans masquage, variantes avec évolution masquée.
    await insertType('crc-base', 'CRC_DIABETE', JSON.stringify({ version: 2, tabs: [], customFields: [] }))
    await insertType('crc-cardio', 'CRC_CARDIO', JSON.stringify({ version: 2, extends: 'CRC_DIABETE', hiddenTabs: ['evolution'] }))
    await insertType('crc-endo', 'CRC_ENDO', JSON.stringify({ version: 2, extends: 'CRC_DIABETE', hiddenTabs: ['evolution'] }))
    await insertType('crc-medgen', 'CRC_MED_GEN', JSON.stringify({ version: 2, extends: 'CRC_DIABETE', hiddenTabs: ['evolution'] }))

    await up142(db)

    expect((await schemaOf('CRC_DIABETE')).hiddenTabs).toEqual(['ficheDiabete'])
    for (const code of ['CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN']) {
      const schema = await schemaOf(code)
      expect(schema.hiddenTabs).toContain('ficheDiabete')
      expect(schema.hiddenTabs).not.toContain('evolution')
      expect(schema.extends).toBe('CRC_DIABETE') // le reste du schéma est préservé
    }
  })

  it('préserve les masquages existants du schéma de base (evolution non retiré)', async () => {
    const original = JSON.stringify({
      version: 2,
      tabs: [],
      customFields: [],
      hiddenTabs: ['evolution'],
    })
    await insertType('crc-base', 'CRC_DIABETE', original)

    await up142(db)

    // La base garde `evolution` masqué et reçoit seulement `ficheDiabete`.
    expect((await schemaOf('CRC_DIABETE')).hiddenTabs).toEqual(['evolution', 'ficheDiabete'])

    await down142(db)

    // down() restaure exactement l'état d'origine (evolution non ré-ajouté ni retiré).
    expect(await schemaOf('CRC_DIABETE')).toEqual(JSON.parse(original))
  })

  it('préserve les onglets et customFields personnalisés', async () => {
    await insertType('crc-cardio', 'CRC_CARDIO', JSON.stringify({
      version: 2,
      extends: 'CRC_DIABETE',
      hiddenTabs: ['evolution'],
      tabs: [{ key: 'admission', title: 'Admission', sections: [{ key: 's', fields: [] }] }],
      customFields: [{ key: 'custom', label: 'Custom', type: 'text' }],
    }))

    await up142(db)

    const schema = await schemaOf('CRC_CARDIO')
    expect(schema.tabs).toHaveLength(1)
    expect(schema.tabs[0].key).toBe('admission')
    expect(schema.customFields).toHaveLength(1)
    expect(schema.hiddenTabs).toEqual(['ficheDiabete'])
  })

  it('est idempotent et tolère les stockages legacy', async () => {
    await insertType('crc-base', 'CRC_DIABETE', '[]') // legacy : ne rien toucher
    await insertType('crc-cardio', 'CRC_CARDIO', JSON.stringify({ version: 2, extends: 'CRC_DIABETE', hiddenTabs: ['evolution'] }))

    await up142(db)
    await up142(db) // idempotent

    expect(await schemaOf('CRC_DIABETE')).toEqual([]) // legacy préservé tel quel
    expect((await schemaOf('CRC_CARDIO')).hiddenTabs).toEqual(['ficheDiabete'])
  })

  it('down rétablit l’état antérieur (base sans masquage, variantes avec évolution)', async () => {
    // La base doit exister pour que 133 la seed (elle ne fait que mettre à jour).
    await insertType('crc-base', 'CRC_DIABETE', '[]')
    await up133(db) // installe base + variantes dans leur état actuel (142-friendly)

    await up142(db)
    await down142(db)

    const base = await schemaOf('CRC_DIABETE')
    expect(base.hiddenTabs).toBeUndefined()
    expect(base.tabs).toHaveLength(9)

    for (const code of ['CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN']) {
      const schema = await schemaOf(code)
      expect(schema.hiddenTabs).toEqual(['evolution'])
    }
  })

  it('s’applique après 133 sur une base fraîche sans doublon', async () => {
    await insertType('crc-base', 'CRC_DIABETE', '[]')
    await up133(db)
    await up142(db)

    const base = await schemaOf('CRC_DIABETE')
    expect(base.hiddenTabs).toEqual(['ficheDiabete'])
    for (const code of ['CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN']) {
      const schema = await schemaOf(code)
      expect(schema.hiddenTabs).toEqual(['ficheDiabete'])
      expect(schema.hiddenTabs).not.toContain('evolution')
    }
  })
})
