import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Kysely, sql } from 'kysely'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { MigrationService } from '../migration.service'

describe('blank forms migrations', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-blank-forms-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('creates both tables with the expected columns and constraints', async () => {
    await new MigrationService(db).runMigrations()

    const templateCols = await sql<{ name: string }>`
      PRAGMA table_info(blank_form_templates)
    `.execute(db)
    const names = templateCols.rows.map((r) => r.name)
    expect(names).toEqual(expect.arrayContaining([
      'id', 'code', 'label', 'description', 'category', 'form_schema',
      'active', 'created_at', 'updated_at',
    ]))

    const docCols = await sql<{ name: string }>`PRAGMA table_info(blank_form_documents)`.execute(db)
    expect(docCols.rows.map((r) => r.name)).toEqual(expect.arrayContaining([
      'id', 'patient_id', 'template_id', 'form_data', 'status', 'signed_at',
      'created_at', 'updated_at',
    ]))

    const indexes = await sql<{ name: string }>`
      PRAGMA index_list(blank_form_documents)
    `.execute(db)
    expect(indexes.rows.map((r) => r.name)).toContain('idx_bfd_patient_id')
  })

  it('seeds exactly 8 active templates with unique codes and valid schemas', async () => {
    await new MigrationService(db).runMigrations()

    const rows = await db.selectFrom('blank_form_templates').selectAll().execute()
    expect(rows).toHaveLength(8)
    expect(new Set(rows.map((r) => r.code)).size).toBe(8)
    expect(rows.every((r) => r.active === 1)).toBe(true)
    expect(rows.map((r) => r.code).sort()).toEqual([
      'fiche-pratique-hdj', 'fiche-reference-patient', 'lettre-bilan-oph-cardio',
      'lettre-demande-avis', 'ordo-groupes', 'ordo-sortie',
      'protocole-insuline-lente', 'protocole-insuline-semi-lente',
    ])
    for (const row of rows) {
      const schema = JSON.parse(row.form_schema)
      expect(Array.isArray(schema.sections)).toBe(true)
      expect(schema.sections.length).toBeGreaterThan(0)
    }
  })
})
