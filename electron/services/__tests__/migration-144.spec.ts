import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up144, down as down144 } from '../../migrations/144-protocole-insuline-updates'

describe('Migration 144 — protocoles insuline LENTE / SEMI-LENTE', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m144-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        form_schema TEXT
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function insertType(id: string, code: string, schema: unknown) {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema)
      VALUES (${id}, ${code}, ${JSON.stringify(schema)})
    `.execute(db)
  }

  async function schemaOf(code: string): Promise<any> {
    const res = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return JSON.parse(res.rows[0].form_schema)
  }

  function protocolSchema(basalFields: any[], extra: Record<string, any> = {}) {
    return {
      version: 2,
      hiddenTabs: [],
      customFields: [{ key: 'note', label: 'Note', type: 'text' }],
      tabs: [
        { key: 'identite', title: 'Informations générales', sections: [{ key: 'identite', title: 'Informations générales', fields: [
          { key: 'typeInsuline', label: 'Type d’insuline', type: 'select' },
          { key: 'date', label: 'Date', type: 'date' },
        ] }] },
        { key: 'protocole', title: 'Protocole', sections: [
          { key: 'grille', title: 'Grille d’ajustement', fields: [
            { key: 'grilleEntete', label: 'Grille', type: 'static', text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner' },
            { key: 'range_1', label: '0,80–1,00', type: 'static', text: '0,80–1,00' },
            { key: 'dose_1_0', label: '0,80–1,00 — Petit-déjeuner', type: 'number' },
            { key: 'dose_1_1', label: '0,80–1,00 — Déjeuner', type: 'number' },
            { key: 'dose_1_2', label: '0,80–1,00 — Dîner', type: 'number' },
          ] },
          { key: 'basal', title: 'Insulatard (basal)', fields: basalFields },
        ] },
      ],
      ...extra,
    }
  }

  it('ajoute Insulatard matin+soir, met à jour la plage 0,80–1,09 et ajoute le facteur de pondération', async () => {
    await insertType('lente', 'protocole-insuline-lente', protocolSchema([
      { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } },
    ]))
    await insertType('semi', 'protocole-insuline-semi-lente', protocolSchema([
      { key: 'insulatardMatin', label: 'Insulatard du matin', type: 'number', layout: { width: 12 } },
      { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } },
    ], { hiddenTabs: ['evolution'] }))

    await up144(db)

    for (const code of ['protocole-insuline-lente', 'protocole-insuline-semi-lente']) {
      const schema = await schemaOf(code)
      const grille = schema.tabs[1].sections[0]
      expect(grille.fields[0].key).toBe('facteurPonderation')
      expect(grille.fields[0].label).toBe('Facteur de pondération')
      const range = grille.fields.find((f: any) => f.key === 'range_1')
      expect(range.label).toBe('0,80–1,09')
      expect(range.text).toBe('0,80–1,09')
      const dose = grille.fields.find((f: any) => f.key === 'dose_1_0')
      expect(dose.label).toBe('0,80–1,09 — Petit-déjeuner')
      const basal = schema.tabs[1].sections[1].fields.map((f: any) => f.key)
      expect(basal).toEqual(['insulatardMatin', 'insulatardSoir'])
      expect(schema.customFields.map((f: any) => f.key)).toEqual(['note'])
    }
    expect((await schemaOf('protocole-insuline-semi-lente')).hiddenTabs).toEqual(['evolution'])
  })

  it('est idempotente et tolère les schémas absents/vides/invalides', async () => {
    await insertType('lente', 'protocole-insuline-lente', protocolSchema([
      { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number' },
    ]))
    await up144(db)
    const first = JSON.stringify(await schemaOf('protocole-insuline-lente'))
    await up144(db)
    expect(JSON.stringify(await schemaOf('protocole-insuline-lente'))).toBe(first)
    await down144(db)
    await sql`INSERT INTO clinical_document_types (id, code, form_schema) VALUES ('bad', 'autre', 'not-json'), ('empty', 'protocole-insuline-semi-lente', '[]')`.execute(db)
    await expect(up144(db)).resolves.toBeUndefined()
  })
})

