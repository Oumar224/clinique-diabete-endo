import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up146, down as down146 } from '../../migrations/146-fiche-pratique-hdj-dynamic-widget'

describe('Migration 146 — Fiche pratique HDJ widget dynamique', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m146-'))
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

  async function schemaOf(code: string): Promise<any> {
    const res = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return JSON.parse(res.rows[0].form_schema)
  }

  it('remplace le schéma legacy plat de fiche-pratique-hdj par le widget standalone', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema) VALUES
        ('hdj', 'fiche-pratique-hdj', '[{"key":"section_identite","type":"static"}]'),
        ('other', 'CRH_DIABETE', '{"version":2,"tabs":[]}')
    `.execute(db)
    await up146(db)
    const schema = await schemaOf('fiche-pratique-hdj')
    expect(schema.version).toBe(2)
    expect(schema.tabs).toHaveLength(1)
    expect(schema.tabs[0].sections[0].widget).toBe('FichePratiqueHdjForm')
    expect(schema.customFields).toEqual([])
    expect(await schemaOf('CRH_DIABETE')).toEqual({ version: 2, tabs: [] })
    await up146(db) // idempotente
    expect((await schemaOf('fiche-pratique-hdj')).tabs[0].sections[0].widget).toBe('FichePratiqueHdjForm')
    await down146(db)
  })
})

