import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import {
  up as up143,
  down as down143,
} from '../../migrations/143-remove-patient-identity-from-clinical-forms'

describe('Migration 143 — retrait des champs identité patient des formulaires cliniques', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m143-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
    await sql`
      CREATE TABLE clinical_document_types (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        form_schema TEXT NOT NULL DEFAULT '[]'
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  async function insertType(id: string, schema: unknown) {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema)
      VALUES (${id}, ${id}, ${JSON.stringify(schema)})
    `.execute(db)
  }

  async function schemaOf(id: string): Promise<any> {
    const res = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE id = ${id}
    `.execute(db)
    return JSON.parse(res.rows[0].form_schema)
  }

  it('nettoie un schéma legacy plat : retire les champs identité, supprime ou renomme les sections', async () => {
    await insertType('hdj', [
      { key: 'section_identite', label: 'Identité', type: 'static', text: 'Identité' },
      { key: 'nom', label: 'Nom', type: 'text' },
      { key: 'prenom', label: 'Prénom', type: 'text' },
      { key: 'age', label: 'Age', type: 'number' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'motif', label: 'Motif', type: 'select' },
      { key: 'section_holter', label: 'Holter', type: 'static', text: 'Holter' },
      { key: 'ta', label: 'TA', type: 'number' },
    ])
    await insertType('ref', [
      { key: 'section_identite', label: 'Identité', type: 'static', text: 'Identité' },
      { key: 'prenomsNom', label: 'Prénoms et Nom', type: 'text' },
      { key: 'age', label: 'Age', type: 'number' },
      { key: 'section_admission', label: 'Admission', type: 'static', text: 'Admission' },
      { key: 'recuLe', label: 'Reçu le', type: 'date' },
    ])

    await up143(db)

    const hdj = await schemaOf('hdj')
    expect(hdj.map((f: any) => f.key)).toEqual(['section_identite', 'date', 'motif', 'section_holter', 'ta'])
    expect(hdj[0].label).toBe('Informations générales')
    expect(hdj[0].text).toBe('Informations générales')
    const ref = await schemaOf('ref')
    expect(ref.map((f: any) => f.key)).toEqual(['section_admission', 'recuLe'])
  })

  it('nettoie un schéma v2 : titres renommés, sections/onglets vides retirés, le reste est préservé', async () => {
    await insertType('ordo', {
      version: 2,
      hiddenTabs: ['evolution'],
      tabs: [
        {
          key: 'identite',
          title: 'Identité',
          sections: [{
            key: 'identite',
            title: 'Identité',
            fields: [
              { key: 'date', label: 'Date', type: 'date' },
              { key: 'nomPatient', label: 'Nom du patient', type: 'text' },
              { key: 'age', label: 'âge', type: 'number' },
              { key: 'typeDocument', label: 'Type de document', type: 'select' },
            ],
          }],
        },
        {
          key: 'ordonnance',
          title: 'Ordonnance',
          sections: [{
            key: 'meds',
            title: 'Médicaments',
            fields: [{
              key: 'medicaments',
              label: 'Médicaments',
              type: 'repeatable',
              fields: [{ key: 'nom', label: 'Nom', type: 'text' }],
            }],
          }],
        },
        {
          key: 'identiteSeule',
          title: 'Identité',
          sections: [{
            key: 'identite',
            title: 'Identité',
            fields: [{ key: 'prenom', label: 'Prénom', type: 'text' }],
          }],
        },
      ],
      customFields: [
        { key: 'quartier', label: 'Quartier', type: 'text' },
        { key: 'note', label: 'Note', type: 'textarea' },
      ],
    })

    await up143(db)

    const s = await schemaOf('ordo')
    expect(s.hiddenTabs).toEqual(['evolution'])
    expect(s.tabs.map((t: any) => t.key)).toEqual(['identite', 'ordonnance'])
    expect(s.tabs[0].title).toBe('Informations générales')
    expect(s.tabs[0].sections[0].title).toBe('Informations générales')
    expect(s.tabs[0].sections[0].fields.map((f: any) => f.key)).toEqual(['date', 'typeDocument'])
    expect(s.tabs[1].sections[0].fields[0].fields.map((f: any) => f.key)).toEqual(['nom'])
    expect(s.customFields.map((f: any) => f.key)).toEqual(['note'])
  })

  it('est idempotente, tolère legacy/JSON invalide et ne touche pas les schémas sans identité', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema)
      VALUES ('legacy', 'legacy', '[]'), ('bad', 'bad', 'not-json')
    `.execute(db)
    await insertType('plain', {
      version: 2,
      tabs: [{
        key: 't',
        title: 'T',
        sections: [{ key: 's', title: 'S', fields: [{ key: 'note', label: 'Note', type: 'text' }] }],
      }],
    })
    const before = JSON.stringify(await schemaOf('plain'))

    await up143(db)
    await up143(db)

    expect(await schemaOf('legacy')).toEqual([])
    const badRow = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE id = 'bad'
    `.execute(db)
    expect(badRow.rows[0].form_schema).toBe('not-json')
    expect(JSON.stringify(await schemaOf('plain'))).toBe(before)
    await down143(db)
  })
})
