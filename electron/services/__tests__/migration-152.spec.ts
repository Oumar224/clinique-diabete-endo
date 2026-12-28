import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up152, down as down152 } from '../../migrations/152-hopital-du-jour'

describe('Migration 152 — Hôpital Du Jour / retrait CR_HDJ', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m152-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        form_schema TEXT,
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

  async function typeOf(code: string): Promise<{ label: string; is_active: number; form_schema: string }> {
    const r = await sql<{ label: string; is_active: number; form_schema: string }>`
      SELECT label, is_active, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return r.rows[0]
  }

  it('renomme fiche-pratique-hdj en Hôpital Du Jour, désactive CR_HDJ et préserve les documents existants', async () => {
    const schema = JSON.stringify({
      version: 2,
      tabs: [{ key: 'fichePratiqueHdj', title: 'Fiche pratique HDJ', sections: [{ title: 'Fiche pratique HDJ' }] }],
    })
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, is_active) VALUES
        ('hdj', 'fiche-pratique-hdj', 'Fiche pratique HDJ', ${schema}, 1),
        ('crhdj', 'CR_HDJ', 'Compte rendu d’hospitalisation de jour', '{"version":2,"tabs":[]}', 1),
        ('other', 'CRH_DIABETE', 'Compte-Rendu d’Hospitalisation — Diabéto', '{"version":2,"tabs":[]}', 1)
    `.execute(db)
    await sql`
      INSERT INTO patient_clinical_documents (id, document_type_id) VALUES ('doc-1', 'crhdj')
    `.execute(db)

    await up152(db)
    const hdj = await typeOf('fiche-pratique-hdj')
    expect(hdj.label).toBe('Hôpital Du Jour')
    expect(JSON.parse(hdj.form_schema).tabs[0].title).toBe('Hôpital Du Jour')
    expect(JSON.parse(hdj.form_schema).tabs[0].sections[0].title).toBe('Hôpital Du Jour')
    expect(hdj.is_active).toBe(1)
    expect(await typeOf('CR_HDJ')).toMatchObject({ is_active: 0, label: 'Compte rendu d’hospitalisation de jour' })
    expect(await typeOf('CRH_DIABETE')).toMatchObject({ is_active: 1, label: 'Compte-Rendu d’Hospitalisation — Diabéto' })
    const docs = await sql<{ id: string; document_type_id: string }>`
      SELECT id, document_type_id FROM patient_clinical_documents
    `.execute(db)
    expect(docs.rows).toEqual([{ id: 'doc-1', document_type_id: 'crhdj' }])

    await up152(db) // idempotente
    expect((await typeOf('fiche-pratique-hdj')).label).toBe('Hôpital Du Jour')
    expect((await typeOf('CR_HDJ')).is_active).toBe(0)

    await down152(db)
    const hdjDown = await typeOf('fiche-pratique-hdj')
    expect(hdjDown.label).toBe('Fiche pratique HDJ')
    expect(JSON.parse(hdjDown.form_schema).tabs[0].title).toBe('Fiche pratique HDJ')
    expect((await typeOf('CR_HDJ')).is_active).toBe(1)
  })
})
