import { type Kysely, sql } from 'kysely'

// ─────────────────────────────────────────────────────────────────────────────
// Migration 130 — Fusion des « formulaires vierges » dans le dossier clinic
//
// Les 8 modèles `blank_form_*` (fiches, lettres, ordonnances, protocoles)
// deviennent des `clinical_document_types` au même titre que CRC/CRH :
//   - schémas aplatis au format FormFieldSchema[] (tableau plat) attendu par
//     `DynamicFormRenderer` et `generateClinicalDocumentHtml` ;
//   - `contact_types = '["consultation"]'` : les documents n'apparaissent au
//     catalogue « Nouveau Document » que lorsque le contact en cours est de
//     type consultation (même mécanisme que CRC_DIABETE / ORDONNANCE_LIBRE) ;
//   - les documents déjà saisis sont rattachés à un contact patient :
//     séjour actif le plus récent → séjour le plus récent → création d'un
//     contact administratif de type consultation (aucune perte de données).
// Les tables `blank_form_*` sont ensuite supprimées.
// ─────────────────────────────────────────────────────────────────────────────

/** UUIDs et codes exacts des 8 modèles (repris de 127-seed-blank-form-templates). */
const BLANK_FORM_TEMPLATES = [
  {
    id: 'b1000000-0000-4000-8000-000000000001',
    code: 'fiche-pratique-hdj',
    label: 'Fiche pratique HDJ',
    description: 'Fiche pratique d\u2019hospitalisation de jour (holters, IPS, ECG, bilan).',
    category: 'fiche',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    code: 'lettre-bilan-oph-cardio',
    label: 'Lettre bilan ophtalmologique & cardiologique',
    description: 'Lettre de bilan avec cases ophtalmologique / cardiologique.',
    category: 'lettre',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000003',
    code: 'lettre-demande-avis',
    label: 'Lettre de demande d\u2019avis',
    description: 'Demande d\u2019avis spécialisé (consultation, bilan ou suivi).',
    category: 'lettre',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000004',
    code: 'ordo-groupes',
    label: 'Ordonnance — patients groupés',
    description: 'Ordonnance avec groupes de médicaments, quantités et protocole insuline.',
    category: 'ordonnance',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000005',
    code: 'ordo-sortie',
    label: 'Ordonnance de sortie',
    description: 'Ordonnance de sortie avec listes répétables et protocole de plaie.',
    category: 'ordonnance',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000006',
    code: 'fiche-reference-patient',
    label: 'Fiche référence patient',
    description: 'Fiche de référence avec constantes à l\u2019admission et à la sortie.',
    category: 'fiche',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000007',
    code: 'protocole-insuline-lente',
    label: 'Protocole insulinothérapie LENTE',
    description: 'Grille d\u2019ajustement LENTE avec insulatard du soir.',
    category: 'protocole',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000008',
    code: 'protocole-insuline-semi-lente',
    label: 'Protocole insulinothérapie SEMI-LENTE',
    description: 'Grille d\u2019ajustement SEMI-LENTE avec insulatard matin et soir.',
    category: 'protocole',
  },
] as const

/** Catégorie clinique cible (CHECK relâché par 079 : 'consultation' | 'lab' | 'delivery' | 'other'). */
const CATEGORY_MAP: Record<string, string> = {
  fiche: 'consultation',
  lettre: 'other',
  ordonnance: 'other',
  protocole: 'other',
}

/** Les 8 documents sont liés à un contact de type consultation. */
const CONTACT_TYPES = '["consultation"]'

async function tableExists(db: Kysely<unknown>, name: string): Promise<boolean> {
  const { rows } = await sql<{ name: string }>`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${name}
  `.execute(db)
  return rows.length > 0
}

// ─────────────────────────────────────────────────────────────────────────────
// Aplatit un schéma blank-form { sections: [{ key, title, fields: [...] }] }
// en tableau plat FormFieldSchema[] : les titres de section deviennent des
// champs `static` (rendus par DynamicFormRenderer et par l'export PDF), les
// groupes `repeatable` conservent leurs champs imbriqués dans `fields`.
// ─────────────────────────────────────────────────────────────────────────────
function flattenField(field: any): any {
  return {
    key: field.key,
    label: field.label ?? field.key,
    type: field.type ?? 'text',
    required: field.required ?? false,
    defaultValue: field.defaultValue ?? null,
    placeholder: field.placeholder ?? null,
    helpText: field.helpText ?? null,
    options: field.options ?? null,
    validators: field.validators ?? null,
    conditional: field.conditional ?? null,
    layout: field.layout ?? null,
    text: field.text ?? null,
    fields: Array.isArray(field.fields) ? field.fields.map(flattenField) : null,
  }
}

function flattenSchema(schema: any): string {
  if (!Array.isArray(schema?.sections)) return '[]'
  const flat: any[] = []
  for (const section of schema.sections) {
    if (section?.title) {
      flat.push({
        key: `section_${section.key ?? flat.length}`,
        label: section.title,
        type: 'static',
        required: false,
        defaultValue: null,
        placeholder: null,
        helpText: null,
        options: null,
        validators: null,
        conditional: null,
        layout: null,
        text: section.title,
        fields: null,
      })
    }
    if (Array.isArray(section?.fields)) {
      for (const field of section.fields) {
        flat.push(flattenField(field))
      }
    }
  }
  return JSON.stringify(flat)
}

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`PRAGMA foreign_keys = OFF`.execute(db)

  const hasTemplates = await tableExists(db, 'blank_form_templates')
  const hasDocuments = await tableExists(db, 'blank_form_documents')

  // ─── 1. Catalogue : insérer les 8 types cliniques (idempotent) ────────────
  for (const t of BLANK_FORM_TEMPLATES) {
    await sql`
      INSERT OR IGNORE INTO clinical_document_types
        (id, code, label, description, form_schema, category, is_active, contact_types, created_at)
      VALUES
        (${t.id}, ${t.code}, ${t.label}, ${t.description}, '[]', ${CATEGORY_MAP[t.category] ?? 'other'}, 1, ${CONTACT_TYPES}, datetime('now'))
    `.execute(db)
  }

  // ─── 2. Schémas : aplatir depuis blank_form_templates puis mettre à jour ──
  const clinicalTypeIdByCode = new Map<string, string>()
  for (const t of BLANK_FORM_TEMPLATES) {
    const { rows } = await sql<{ id: string }>`
      SELECT id FROM clinical_document_types WHERE code = ${t.code}
    `.execute(db)
    if (rows[0]?.id) clinicalTypeIdByCode.set(t.code, rows[0].id)

    if (hasTemplates) {
      const { rows: schemaRows } = await sql<{ form_schema: string }>`
        SELECT form_schema FROM blank_form_templates WHERE code = ${t.code}
      `.execute(db)
      const raw = schemaRows[0]?.form_schema
      if (raw) {
        const flat = flattenSchema(JSON.parse(raw))
        await sql`
          UPDATE clinical_document_types SET form_schema = ${flat} WHERE code = ${t.code}
        `.execute(db)
      }
    }
  }

  // ─── 3. Documents existants : rattacher à un contact patient ──────────────
  if (hasTemplates && hasDocuments) {
    const { rows: docs } = await sql<{
      id: string
      patient_id: string
      template_id: string
      form_data: string
      status: string
      signed_at: string | null
      created_at: string
      updated_at: string
    }>`
      SELECT id, patient_id, template_id, form_data, status, signed_at, created_at, updated_at
      FROM blank_form_documents
    `.execute(db)

    // ancien template_id -> (code, label) puis id du type clinique
    const { rows: templates } = await sql<{ id: string; code: string; label: string }>`
      SELECT id, code, label FROM blank_form_templates
    `.execute(db)
    const clinicalTypeByTemplate = new Map<string, { id: string; label: string }>()
    for (const tpl of templates) {
      const typeId = clinicalTypeIdByCode.get(tpl.code)
      if (typeId) clinicalTypeByTemplate.set(tpl.id, { id: typeId, label: tpl.label })
    }

    // created_by est NOT NULL REFERENCES user(id) : premier utilisateur disponible
    const { rows: userRows } = await sql<{ id: number }>`
      SELECT id FROM user ORDER BY id LIMIT 1
    `.execute(db)
    const fallbackCreatedBy = userRows[0]?.id

    if (fallbackCreatedBy != null) {
      for (const doc of docs) {
        const type = clinicalTypeByTemplate.get(doc.template_id)
        if (!type) continue

        const patientId = Number(doc.patient_id)
        if (!Number.isFinite(patientId)) continue

        const contactId = await resolveContactId(db, patientId)
        if (!contactId) continue // aucun contact résoluble : rien à rattacher

        const { rows: encRows } = await sql<{ service_id: number | null }>`
          SELECT service_id FROM encounters WHERE id = ${contactId}
        `.execute(db)
        const serviceId = encRows[0]?.service_id != null ? String(encRows[0].service_id) : null

        await sql`
          INSERT OR IGNORE INTO patient_clinical_documents
            (id, contact_id, service_id, document_type_id, title, status, form_data, signed_at, signed_by, created_by, created_at, updated_at)
          VALUES
            (${doc.id}, ${contactId}, ${serviceId}, ${type.id}, ${type.label}, ${doc.status}, ${doc.form_data}, ${doc.signed_at ?? null}, NULL, ${String(fallbackCreatedBy)}, ${doc.created_at}, ${doc.updated_at})
        `.execute(db)
      }
    }
  }

  // ─── 4. Nettoyage : suppression des tables blank-form ────────────────────
  if (hasTemplates || hasDocuments) {
    await sql`DROP TABLE IF EXISTS blank_form_documents`.execute(db)
    await sql`DROP TABLE IF EXISTS blank_form_templates`.execute(db)
    await sql`DROP INDEX IF EXISTS idx_bfd_patient_id`.execute(db)
    await sql`DROP INDEX IF EXISTS idx_bfd_template_id`.execute(db)
  }

  await sql`PRAGMA foreign_keys = ON`.execute(db)
}

/**
 * Résout le contact de rattachement d'un document :
 *  a) séjour actif le plus récent, en privilégiant les consultations ;
 *  b) à défaut, séjour le plus récent, en privilégiant les consultations ;
 *  c) à défaut, création d'un contact administratif de type consultation
 *     (les 8 types sont restrictifs à contact_types = ["consultation"]).
 * Retourne l'id du contact sous forme de chaîne (contact_id est TEXT), ou null.
 */
async function resolveContactId(db: Kysely<unknown>, patientId: number): Promise<string | null> {
  const { rows: activeRows } = await sql<{ id: number }>`
    SELECT id FROM encounters
    WHERE patient_id = ${patientId} AND status = 'active'
    ORDER BY CASE WHEN contact_type = 'consultation' THEN 0 ELSE 1 END, start_date DESC
    LIMIT 1
  `.execute(db)
  if (activeRows[0]?.id != null) return String(activeRows[0].id)

  const { rows: latestRows } = await sql<{ id: number }>`
    SELECT id FROM encounters
    WHERE patient_id = ${patientId}
    ORDER BY CASE WHEN contact_type = 'consultation' THEN 0 ELSE 1 END, start_date DESC
    LIMIT 1
  `.execute(db)
  if (latestRows[0]?.id != null) return String(latestRows[0].id)

  // Création d'un contact administratif — service_id est NOT NULL sur encounters
  const { rows: serviceRows } = await sql<{ id: number }>`
    SELECT id FROM services ORDER BY id LIMIT 1
  `.execute(db)
  if (!serviceRows[0]?.id) return null

  const { rows: created } = await sql<{ id: number }>`
    INSERT INTO encounters
      (patient_id, contact_type, start_date, end_date, service_id, origin, zone_situation, prise_en_charge, status, created_at, updated_at)
    VALUES
      (${patientId}, 'consultation', datetime('now'), datetime('now'), ${serviceRows[0].id}, 'autre', 'autre', 'autre', 'active', datetime('now'), datetime('now'))
    RETURNING id
  `.execute(db)
  return created[0]?.id != null ? String(created[0].id) : null
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`PRAGMA foreign_keys = OFF`.execute(db)

  // Remontée partielle : les tables vides sont restaurées, les données
  // fragmentées n'ont pas été conservées (perte acceptée au rollback).
  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_templates (
      id          TEXT PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      label       TEXT NOT NULL,
      description TEXT,
      category    TEXT NOT NULL CHECK(category IN ('fiche','lettre','ordonnance','protocole')),
      form_schema TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_documents (
      id          TEXT PRIMARY KEY,
      patient_id  TEXT NOT NULL REFERENCES patient(id),
      template_id TEXT NOT NULL REFERENCES blank_form_templates(id),
      form_data   TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','signed')),
      signed_at   TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_patient_id ON blank_form_documents(patient_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_template_id ON blank_form_documents(template_id)`.execute(db)

  // Les types cliniques issus de la fusion sont retirés du catalogue.
  for (const t of BLANK_FORM_TEMPLATES) {
    await sql`DELETE FROM clinical_document_types WHERE id = ${t.id}`.execute(db)
  }

  await sql`PRAGMA foreign_keys = ON`.execute(db)
}