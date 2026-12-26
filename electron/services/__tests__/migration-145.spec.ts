import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up145, down as down145 } from '../../migrations/145-ordonnance-libre-consignes-field'

describe('Migration 145 — champ Consignes Ordonnance Libre', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m145-'))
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

  it('ajoute la section/champ Consignes à l’onglet Ordonnance sans écraser le reste', async () => {
    await insertType('ordo', 'ORDONNANCE_LIBRE', {
      version: 2,
      tabs: [{
        key: 'ordonnance',
        title: 'Ordonnance',
        sections: [{ key: 'ordonnanceSection', title: 'Ordonnance', widget: 'ordonnance', fields: [] }],
      }],
      customFields: [{ key: 'extra', label: 'Extra', type: 'text' }],
    })
    await up145(db)
    const schema = await schemaOf('ORDONNANCE_LIBRE')
    const sections = schema.tabs[0].sections
    expect(sections[0]).toEqual({ key: 'ordonnanceSection', title: 'Ordonnance', widget: 'ordonnance', fields: [] })
    expect(sections[1]).toEqual({
      key: 'consignesSection',
      title: 'Consignes',
      fields: [{ key: 'consignes', label: 'Consignes', type: 'textarea' }],
    })
    expect(schema.customFields).toEqual([{ key: 'extra', label: 'Extra', type: 'text' }])
    await up145(db)
    expect((await schemaOf('ORDONNANCE_LIBRE')).tabs[0].sections).toHaveLength(2)
  })

  it('tolère les schémas absents/vides/invalides et ne touche pas les autres types', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema)
      VALUES ('empty', 'ORDONNANCE_LIBRE', NULL), ('other', 'protocole-insuline-lente', '{"version":2,"tabs":[]}')
    `.execute(db)
    await expect(up145(db)).resolves.toBeUndefined()
    expect(await schemaOf('protocole-insuline-lente')).toEqual({ version: 2, tabs: [] })
    await down145(db)
  })
})

