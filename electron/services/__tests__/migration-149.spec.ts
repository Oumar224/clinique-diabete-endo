import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up149, down as down149 } from '../../migrations/149-unify-protocole-insuline'

const OLD_LENTE_ID = 'b1000000-0000-4000-8000-000000000007'
const OLD_SEMI_ID = 'b1000000-0000-4000-8000-000000000008'

describe('Migration 149 — protocole insulinothérapie unifié', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m149-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        description TEXT,
        category TEXT NOT NULL,
        form_schema TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        contact_types TEXT NOT NULL DEFAULT '[]'
      )
    `.execute(db)
    await sql`
      CREATE TABLE patient_clinical_documents (
        id TEXT PRIMARY KEY,
        document_type_id TEXT NOT NULL REFERENCES clinical_document_types(id),
        form_data TEXT NOT NULL DEFAULT '{}'
      )
    `.execute(db)
    await sql`
      INSERT INTO clinical_document_types (id, code, label, description, category, form_schema, is_active, contact_types) VALUES
        (${OLD_LENTE_ID}, 'protocole-insuline-lente', 'Protocole insulinothérapie LENTE', '', 'protocole', '{"version":2,"tabs":[]}', 1, '["consultation"]'),
        (${OLD_SEMI_ID}, 'protocole-insuline-semi-lente', 'Protocole insulinothérapie SEMI-LENTE', '', 'protocole', '{"version":2,"tabs":[]}', 1, '["consultation"]'),
        ('crh', 'CRH_DIABETE', 'CRH Diabète', '', 'hospitalization', '{"version":2,"tabs":[]}', 1, '["hospitalisation"]')
    `.execute(db)
    await sql`
      INSERT INTO patient_clinical_documents (id, document_type_id, form_data) VALUES
        ('d-lente', ${OLD_LENTE_ID}, '{"facteurPonderation":0.01}'),
        ('d-semi', ${OLD_SEMI_ID}, '{"typeInsuline":"SEMI-LENTE"}'),
        ('d-crh', 'crh', '{"admission":{}}')
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function typesByCode() {
    const res = await sql<any>`SELECT id, code, label, category, form_schema, contact_types FROM clinical_document_types ORDER BY code`.execute(db)
    return Object.fromEntries(res.rows.map((r: any) => [r.code, r]))
  }

  async function doc(id: string) {
    const res = await sql<any>`SELECT document_type_id, form_data FROM patient_clinical_documents WHERE id = ${id}`.execute(db)
    return res.rows[0]
  }

  it('crée un seul document Protocole insulinothérapie, migre les documents et supprime les anciens types', async () => {
    await up149(db)
    const types = await typesByCode()
    expect(types['protocole-insuline']).toBeDefined()
    expect(types['protocole-insuline'].label).toBe('Protocole insulinothérapie')
    expect(JSON.parse(types['protocole-insuline'].contact_types)).toEqual(['consultation', 'hospitalisation'])
    const schema = JSON.parse(types['protocole-insuline'].form_schema)
    expect(schema.version).toBe(2)
    expect(schema.tabs[0].sections[0].widget).toBe('ProtocoleInsulineForm')
    expect(types['protocole-insuline-lente']).toBeUndefined()
    expect(types['protocole-insuline-semi-lente']).toBeUndefined()

    const lente = await doc('d-lente')
    const semi = await doc('d-semi')
    expect(lente.document_type_id).toBe(types['protocole-insuline'].id)
    expect(semi.document_type_id).toBe(types['protocole-insuline'].id)
    expect(JSON.parse(lente.form_data).typeInsuline).toBe('LENTE')
    expect(JSON.parse(semi.form_data).typeInsuline).toBe('SEMI-LENTE')
    expect((await doc('d-crh')).document_type_id).toBe('crh')
  })

  it('est idempotente et réversible', async () => {
    await up149(db)
    await expect(up149(db)).resolves.toBeUndefined()
    await down149(db)
    const types = await typesByCode()
    expect(types['protocole-insuline']).toBeUndefined()
    expect(types['protocole-insuline-lente']).toBeDefined()
    expect(types['protocole-insuline-semi-lente']).toBeDefined()
    expect((await doc('d-lente')).document_type_id).toBe(OLD_LENTE_ID)
    expect((await doc('d-semi')).document_type_id).toBe(OLD_SEMI_ID)
  })
})
