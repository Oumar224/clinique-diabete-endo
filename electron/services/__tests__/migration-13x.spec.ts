import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import {
  up as up132,
  down as down132,
} from '../../migrations/132-add-clinical-document-type-matching'
import {
  up as up133,
  down as down133,
} from '../../migrations/133-seed-clinical-form-schemas'
import {
  up as up134,
  down as down134,
} from '../../migrations/134-seed-remaining-form-schemas'
import {
  up as up135,
  down as down135,
} from '../../migrations/135-upgrade-ordonnance-schemas-v2'
import {
  up as up136,
  down as down136,
} from '../../migrations/136-seed-cr-labo-crhdj'
import {
  up as up137,
  down as down137,
} from '../../migrations/137-appointment-email-ingestion'
import {
  up as up140,
  down as down140,
} from '../../migrations/140-appointment-email-sent-mode'

async function columnsOf(db: Kysely<any>, table: string): Promise<string[]> {
  const res = await sql<{ name: string }>`SELECT name FROM pragma_table_info(${table})`.execute(db)
  return res.rows.map(r => r.name)
}

describe('Migrations 132 & 133', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-m13x-'))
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
        created_at TEXT DEFAULT (datetime('now'))
      )
    `.execute(db)
    await sql`
      CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)
    `.execute(db)
    await sql`
      CREATE TABLE IF NOT EXISTS appointment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        motif TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        notes TEXT
      )
    `.execute(db)
    await sql`
      CREATE TABLE services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        code TEXT,
        description TEXT,
        duration INTEGER NOT NULL DEFAULT 30,
        color TEXT DEFAULT '#0E5C5B',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now'))
      )
    `.execute(db)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('132 ajoute service_ids de façon idempotente et down la retire', async () => {
    expect(await columnsOf(db, 'clinical_document_types')).not.toContain('service_ids')
    await up132(db)
    await up132(db) // idempotent
    expect(await columnsOf(db, 'clinical_document_types')).toContain('service_ids')

    const row = await sql<{ dflt: string | null }>`
      SELECT dflt_value AS dflt FROM pragma_table_info('clinical_document_types')
      WHERE name = 'service_ids'
    `.execute(db)
    expect(row.rows[0]?.dflt).toContain('[]')

    await down132(db)
    expect(await columnsOf(db, 'clinical_document_types')).not.toContain('service_ids')
  })

  it('133 seed les schémas de base seulement s’ils sont vides', async () => {
    await up132(db)
    const custom = JSON.stringify({
      version: 2,
      tabs: [{ key: 'admission', title: 'Admission', sections: [{ key: 's', fields: [] }] }],
      customFields: [{ key: 'custom', label: 'Custom', type: 'text' }],
    })
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES ('CRH_DIABETE', 'CRH_DIABETE', 'CRH', ${custom}, 'hospitalization'),
             ('CRC_DIABETE', 'CRC_DIABETE', 'CRC', '[]', 'consultation')
    `.execute(db)

    await up133(db)

    const rows = await sql<{ code: string; form_schema: string }>`
      SELECT code, form_schema FROM clinical_document_types WHERE code IN ('CRH_DIABETE', 'CRC_DIABETE')
    `.execute(db)
    const map = new Map(rows.rows.map(r => [r.code, r.form_schema]))
    expect(map.get('CRH_DIABETE')).toBe(custom)
    const crc = JSON.parse(map.get('CRC_DIABETE')!)
    expect(crc.version).toBe(2)
    expect(Array.isArray(crc.tabs)).toBe(true)
    // Le CRC masque la fiche diabète (structure CRH moins la fiche diabète)
    expect(crc.hiddenTabs).toContain('ficheDiabete')
  })

  it('133 insère les 6 variantes avec extends/hiddenTabs/contact_types/category', async () => {
    await up132(db)
    await up133(db)
    await up133(db) // idempotent

    const res = await sql<any>`
      SELECT code, form_schema, category, contact_types FROM clinical_document_types
      WHERE code IN ('CRH_CARDIO', 'CRH_ENDO', 'CRH_MED_GEN', 'CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN')
    `.execute(db)
    expect(res.rows).toHaveLength(6)
    const map = new Map(res.rows.map((r: any) => [r.code, r]))

    const crhCardio = map.get('CRH_CARDIO')
    const crhSchema = JSON.parse(crhCardio.form_schema)
    expect(crhSchema.extends).toBe('CRH_DIABETE')
    expect(crhSchema.hiddenTabs).toContain('ficheDiabete')
    expect(crhCardio.category).toBe('hospitalization')
    expect(JSON.parse(crhCardio.contact_types)).toEqual(['hospitalisation'])

    const crcCardio = map.get('CRC_CARDIO')
    const crcSchema = JSON.parse(crcCardio.form_schema)
    expect(crcSchema.extends).toBe('CRC_DIABETE')
    // Depuis la migration 142, les variantes CRC masquent la fiche diabète
    // (comme les CRH) et gardent l'onglet évolution visible.
    expect(crcSchema.hiddenTabs).toContain('ficheDiabete')
    expect(crcSchema.hiddenTabs).not.toContain('evolution')
    expect(crcCardio.category).toBe('consultation')
    expect(JSON.parse(crcCardio.contact_types)).toEqual(['consultation'])

    const crhMedGen = map.get('CRH_MED_GEN')
    expect(JSON.parse(crhMedGen.form_schema).hiddenTabs).toContain('ficheDiabete')
  })

  it('133 mappe service_ids quand le service existe et reste tolérant sinon', async () => {
    await sql`INSERT INTO services (name, code) VALUES ('Cardiologie', 'CARDIO')`.execute(db)
    await up132(db)
    await up133(db)

    const rows = await sql<{ code: string; service_ids: string }>`
      SELECT code, service_ids FROM clinical_document_types
      WHERE code IN ('CRH_CARDIO', 'CRC_CARDIO', 'CRH_ENDO')
    `.execute(db)
    const map = new Map(rows.rows.map(r => [r.code, JSON.parse(r.service_ids)]))

    const svc = await sql<{ id: number }>`SELECT id FROM services WHERE name = 'Cardiologie'`.execute(db)
    const cardioId = svc.rows[0].id
    expect(map.get('CRH_CARDIO')).toEqual([cardioId])
    expect(map.get('CRC_CARDIO')).toEqual([cardioId])
    expect(map.get('CRH_ENDO')).toEqual([])
  })

  it('134 seed les schémas v2 des formulaires dédiés restants sans écraser les personnalisations', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES ('CRC_OBESITE', 'CRC_OBESITE', 'CRC Obésité', '[]', 'consultation'),
             ('CRC_GESTA', 'CRC_GESTA', 'CRC Gesta', '[]', 'consultation'),
             ('ORDONNANCE_LIBRE', 'ORDONNANCE_LIBRE', 'Ordonnance libre', '[]', 'prescriptions')
    `.execute(db)
    // Personnalisation existante à préserver
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES ('OTHER', 'OTHER', 'Autre', '{"version":2,"tabs":[]}', 'consultation')
    `.execute(db)

    await up134(db)
    await up134(db) // idempotent

    const res = await sql<{ code: string; form_schema: string }>`
      SELECT code, form_schema FROM clinical_document_types
      WHERE code IN ('CRC_OBESITE', 'CRC_GESTA', 'ORDONNANCE_LIBRE', 'OTHER')
    `.execute(db)
    const map = new Map(res.rows.map(r => [r.code, JSON.parse(r.form_schema)]))
    expect(map.get('CRC_OBESITE').version).toBe(2)
    expect(map.get('CRC_OBESITE').tabs[0].sections[0].widget).toBe('CrcObesiteForm')
    expect(map.get('CRC_GESTA').tabs[0].sections[0].widget).toBe('CrcGestaForm')
    expect(map.get('ORDONNANCE_LIBRE').tabs[0].sections[0].widget).toBe('ordonnance')
    expect(map.get('OTHER').tabs).toEqual([])

    await down134(db)
    const after = await sql<{ code: string; form_schema: string }>`
      SELECT code, form_schema FROM clinical_document_types
      WHERE code IN ('CRC_OBESITE', 'CRC_GESTA', 'ORDONNANCE_LIBRE')
    `.execute(db)
    expect(after.rows.every(r => r.form_schema === '[]')).toBe(true)
  })

  it('135 convertit les schémas legacy des protocoles/ordonnances en v2 sans écraser les personnalisations', async () => {
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES ('P1', 'protocole-insuline-lente', 'Protocole LENTE', '[]', 'other'),
             ('P2', 'protocole-insuline-semi-lente', 'Protocole SEMI-LENTE', '[]', 'other'),
             ('O1', 'ordo-groupes', 'Ordo groupes', '[]', 'other'),
             ('CUSTOM', 'ordo-sortie', 'Ordo perso', '[{"key":"custom","type":"text"}]', 'other')
    `.execute(db)

    await up135(db)
    await up135(db) // idempotent

    const res = await sql<{ code: string; form_schema: string }>`
      SELECT code, form_schema FROM clinical_document_types
      WHERE code IN ('protocole-insuline-lente', 'protocole-insuline-semi-lente', 'ordo-groupes', 'ordo-sortie')
    `.execute(db)
    const map = new Map(res.rows.map(r => [r.code, r.form_schema]))

    const lente = JSON.parse(map.get('protocole-insuline-lente')!)
    expect(lente.version).toBe(2)
    expect(lente.tabs.map((t: any) => t.title)).toEqual(['Informations générales', 'Protocole'])
    const sections = lente.tabs.flatMap((t: any) => t.sections)
    expect(sections.map((s: any) => s.title)).toEqual(
      expect.arrayContaining(['Informations générales', 'Grille d’ajustement', 'Insulatard (basal)', 'Règles d’ajustement']),
    )
    const fields = sections.flatMap((s: any) => s.fields.map((f: any) => f.key))
    expect(fields).toContain('range_0')
    expect(fields).toContain('insulatardSoir')

    const semi = JSON.parse(map.get('protocole-insuline-semi-lente')!)
    expect(semi.tabs.flatMap((t: any) => t.sections).flatMap((s: any) => s.fields.map((f: any) => f.key)))
      .toContain('insulatardMatin')

    // Personnalisation préservée
    expect(JSON.parse(map.get('ordo-sortie')!)).toEqual([{ key: 'custom', type: 'text' }])

    await down135(db)
    const after = await sql<{ code: string; form_schema: string }>`
      SELECT code, form_schema FROM clinical_document_types
      WHERE code IN ('protocole-insuline-lente', 'protocole-insuline-semi-lente', 'ordo-groupes')
    `.execute(db)
    for (const row of after.rows) {
      expect(Array.isArray(JSON.parse(row.form_schema))).toBe(true)
    }
  })

  it('136 seed CR_LABO et CR_HDJ (v2) de façon idempotente', async () => {
    await up132(db)
    await up136(db)
    await up136(db)

    const res = await sql<{ code: string; form_schema: string; category: string; contact_types: string }>`
      SELECT code, form_schema, category, contact_types FROM clinical_document_types
      WHERE code IN ('CR_LABO', 'CR_HDJ')
    `.execute(db)
    expect(res.rows).toHaveLength(2)
    for (const row of res.rows) {
      const schema = JSON.parse(row.form_schema)
      expect(schema.version).toBe(2)
      expect(schema.tabs.length).toBeGreaterThanOrEqual(2)
      expect(JSON.parse(row.contact_types)).toContain('consultation')
    }
    await down136(db)
    const after = await sql<{ code: string }>`
      SELECT code FROM clinical_document_types WHERE code IN ('CR_LABO', 'CR_HDJ')
    `.execute(db)
    expect(after.rows).toHaveLength(0)
  })

  it('137 ajoute les colonnes externes RDV, la table de demandes e-mail et les réglages IMAP', async () => {
    await up137(db)
    await up137(db) // idempotent

    const cols = await columnsOf(db, 'appointment')
    expect(cols).toEqual(expect.arrayContaining(['external_source', 'external_id', 'synced_at']))
    const tables = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'email_appointment_requests'
    `.execute(db)
    expect(tables.rows).toHaveLength(1)
    const settings = await sql<{ key: string; value: string }>`
      SELECT key, value FROM app_settings WHERE key IN ('appointment_email_enabled', 'appointment_email_imap_port', 'appointment_email_imap_folder')
    `.execute(db)
    const map = new Map(settings.rows.map(r => [r.key, r.value]))
    expect(map.get('appointment_email_enabled')).toBe('0')
    expect(map.get('appointment_email_imap_port')).toBe('993')
    expect(map.get('appointment_email_imap_folder')).toBe('INBOX')

    await down137(db)
    const colsAfter = await columnsOf(db, 'appointment')
    expect(colsAfter).not.toContain('external_source')
  })

  it('140 ajoute les réglages du mode envoyé (sourceMode + filtre objet)', async () => {
    await up140(db)
    await up140(db) // idempotent
    const res = await sql<{ key: string; value: string }>`
      SELECT key, value FROM app_settings
      WHERE key IN ('appointment_email_source_mode', 'appointment_email_subject_filter')
    `.execute(db)
    const map = new Map(res.rows.map(r => [r.key, r.value]))
    expect(map.get('appointment_email_source_mode')).toBe('inbox')
    expect(map.get('appointment_email_subject_filter')).toBe('')
    await down140(db)
    const after = await sql<any>`
      SELECT key FROM app_settings
      WHERE key IN ('appointment_email_source_mode', 'appointment_email_subject_filter')
    `.execute(db)
    expect(after.rows).toHaveLength(0)
  })

  it('133 down supprime les variantes et restaure les schémas seedés', async () => {
    await up132(db)
    await sql`
      INSERT INTO clinical_document_types (id, code, label, form_schema, category)
      VALUES ('CRH_DIABETE', 'CRH_DIABETE', 'CRH', '[]', 'hospitalization')
    `.execute(db)
    await up133(db)
    await down133(db)

    const variants = await sql<{ code: string }>`
      SELECT code FROM clinical_document_types
      WHERE code IN ('CRH_CARDIO', 'CRH_ENDO', 'CRH_MED_GEN', 'CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN')
    `.execute(db)
    expect(variants.rows).toHaveLength(0)

    const base = await sql<{ form_schema: string }>`
      SELECT form_schema FROM clinical_document_types WHERE code = 'CRH_DIABETE'
    `.execute(db)
    expect(base.rows[0]?.form_schema).toBe('[]')
  })
})
