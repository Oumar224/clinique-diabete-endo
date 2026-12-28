import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up158 } from '../../migrations/158-clean-static-recoverable-form-fields'

describe('Migration 158 — retrait des champs statiques/récupérables des formulaires', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m158-'))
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

  async function insertType(code: string, schema: unknown) {
    await sql`
      INSERT INTO clinical_document_types (id, code, form_schema)
      VALUES (${code}, ${code}, ${JSON.stringify(schema)})
    `.execute(db)
  }

  async function schemaOf(code: string): Promise<any> {
    const res = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    return JSON.parse(res.rows[0].form_schema)
  }

  it('nettoie les schémas plats : champs statiques, dates récupérables et sections vides', async () => {
    await insertType('fiche-reference-patient', [
      { key: 'section_admission', label: 'Admission', type: 'static', text: 'Admission' },
      { key: 'recuLe', label: 'Reçu le', type: 'date' },
      { key: 'recuHeure', label: 'Heure', type: 'text' },
      { key: 'symptomesAdmission', label: "Symptômes d'admission", type: 'textarea' },
      { key: 'section_signature', label: 'Fait à Conakry', type: 'static', text: 'Fait à Conakry' },
      { key: 'faitAConakryLe', label: 'Fait à Conakry le', type: 'date' },
      { key: 'medecinGarde', label: 'Signature', type: 'static', text: 'Médecin du jour / de garde' },
    ])
    await insertType('lettre-bilan-oph-cardio', [
      { key: 'section_bilans', label: 'Bilans', type: 'static', text: 'Bilans' },
      { key: 'bilansCoches', label: 'Bilans', type: 'checkbox' },
      { key: 'hba1c', label: 'HbA1c (%)', type: 'number' },
      { key: 'dateRealisee', label: 'Date réalisée', type: 'date' },
      { key: 'section_corps', label: 'Corps de la lettre', type: 'static', text: 'Corps de la lettre' },
      { key: 'corpsStatique', label: 'Texte institutionnel', type: 'static', text: 'Texte' },
      { key: 'section_signature', label: 'Signature', type: 'static', text: 'Signature' },
      { key: 'signatureBloc', label: 'Signature', type: 'static', text: 'Dr BAH' },
    ])

    await up158(db)

    const fiche = await schemaOf('fiche-reference-patient')
    expect(fiche.map((f: any) => f.key)).toEqual(['section_admission', 'symptomesAdmission'])
    const lettre = await schemaOf('lettre-bilan-oph-cardio')
    expect(lettre.map((f: any) => f.key)).toEqual(['section_bilans', 'bilansCoches'])
  })

  it('nettoie les schémas v2 : retire statiques, dates et sections/onglets vidés', async () => {
    await insertType('ordo-sortie', {
      version: 2,
      tabs: [
        {
          key: 'identite',
          title: 'Informations générales',
          sections: [{ key: 'identite', title: 'Informations générales', fields: [
            { key: 'date', label: 'Date', type: 'date' },
            { key: 'corps', label: 'Corps', type: 'textarea' },
          ] }],
        },
        {
          key: 'cloture',
          title: 'Clôture',
          sections: [
            { key: 'suivi', title: 'Suivi', fields: [{ key: 'envoyerBilanA', label: 'Envoyer le bilan à', type: 'text' }] },
            { key: 'signature', title: 'Signature', fields: [{ key: 'signatureBloc', label: 'Signature', type: 'static', text: 'Dr BAH' }] },
          ],
        },
      ],
    })
    await insertType('ordo-groupes', {
      version: 2,
      tabs: [{
        key: 'ordonnance',
        title: 'Ordonnance',
        sections: [{
          key: 'protocoleInsulinotherapie',
          title: 'Protocole insulinothérapie (optionnel)',
          fields: [
            { key: 'grilleEntete', label: 'Protocole insulinothérapie', type: 'static', text: 'Entête' },
            { key: 'grille_0_range', label: '<0,80', type: 'static', text: '<0,80' },
            { key: 'grille_0_0', label: '<0,80 — Petit-déjeuner', type: 'number' },
            { key: 'grilleFin', label: 'Consigne', type: 'static', text: 'Boire beaucoup d’eau' },
          ],
        }],
      }],
    })

    await up158(db)

    const sortie = await schemaOf('ordo-sortie')
    expect(sortie.tabs[0].sections[0].fields.map((f: any) => f.key)).toEqual(['corps'])
    expect(sortie.tabs[1].sections.map((s: any) => s.key)).toEqual(['suivi'])
    const groupes = await schemaOf('ordo-groupes')
    expect(groupes.tabs[0].sections[0].fields.map((f: any) => f.key)).toEqual(['grille_0_0'])
  })

  it('est idempotente et laisse les autres types intacts', async () => {
    const other = {
      version: 2,
      tabs: [{ key: 't', title: 'T', sections: [{ key: 's', title: 'S', fields: [
        { key: 'signatureBloc', label: 'Signature', type: 'static', text: 'Autre document' },
      ] }] }],
    }
    await insertType('autre-document', other)
    await insertType('lettre-demande-avis', [
      { key: 'section_identite', label: 'Informations générales', type: 'static', text: 'Informations générales' },
      { key: 'diabeteType', label: 'Diabétique de type', type: 'select' },
      { key: 'section_signature', label: 'Signature', type: 'static', text: 'Signature' },
      { key: 'signatureBloc', label: 'Signature', type: 'static', text: 'Dr BAH' },
    ])

    await up158(db)
    const once = await schemaOf('lettre-demande-avis')
    await up158(db)
    const twice = await schemaOf('lettre-demande-avis')
    expect(twice).toEqual(once)
    expect(once.map((f: any) => f.key)).toEqual(['section_identite', 'diabeteType'])
    expect(await schemaOf('autre-document')).toEqual(other)
  })
})
