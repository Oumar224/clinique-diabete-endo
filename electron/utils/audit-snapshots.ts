import { container } from 'tsyringe'
import { sql } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import { normalizeAuditModelName } from './audit-masking'

/**
 * Snapshots avant/après génériques pour le journal d'audit.
 *
 * Chaque modèle métier est associé à sa table SQLite locale et à sa clé
 * primaire. Les tables/colonnes proviennent exclusivement de la table de
 * correspondance ci-dessous (jamais du payload renderer).
 */

export interface AuditSnapshotTarget {
  table: string
  idColumn: string
}

const SNAPSHOT_TABLES: Record<string, AuditSnapshotTarget> = {
  patient: { table: 'patient', idColumn: 'id' },
  patient_attachment: { table: 'patient_attachments', idColumn: 'id' },
  patient_acte: { table: 'patient_actes', idColumn: 'id' },
  patient_care: { table: 'plan_soins', idColumn: 'id' },
  trusted_person: { table: 'trusted_persons', idColumn: 'id' },
  clinical_document: { table: 'patient_clinical_documents', idColumn: 'id' },
  clinical_document_type: { table: 'clinical_document_types', idColumn: 'id' },
  administrative_document: { table: 'administrative_documents', idColumn: 'id' },
  administrative_document_type: { table: 'administrative_document_types', idColumn: 'id' },
  appointment: { table: 'appointment', idColumn: 'id' },
  encounter: { table: 'encounters', idColumn: 'id' },
  encounter_movement: { table: 'encounter_movements', idColumn: 'id' },
  stay: { table: 'stays', idColumn: 'id' },
  stay_movement: { table: 'stay_movements', idColumn: 'id' },
  vital_sign: { table: 'vital_signs', idColumn: 'id' },
  vital_sign_item: { table: 'vital_signs_items', idColumn: 'id' },
  prescription: { table: 'prescriptions', idColumn: 'id' },
  plan_soins: { table: 'plan_soins', idColumn: 'id' },
  plan_soin: { table: 'plan_soins', idColumn: 'id' },
  plan_soins_item: { table: 'plan_soins_items', idColumn: 'id' },
  dispositif: { table: 'dispositifs', idColumn: 'id' },
  dispositif_type: { table: 'dispositif_types', idColumn: 'id' },
  conservateur: { table: 'conservateurs_stockage', idColumn: 'id' },
  conservateur_champ_localisation: { table: 'conservateurs_champs_localisation', idColumn: 'id' },
  document_attachment: { table: 'document_attachments', idColumn: 'id' },
  exam_request: { table: 'exam_requests', idColumn: 'id' },
  exam_request_attachment: { table: 'exam_request_attachments', idColumn: 'id' },
  exam_type: { table: 'exam_types', idColumn: 'id' },
  exam_parameter: { table: 'exam_parameters', idColumn: 'id' },
  exam_result: { table: 'exam_results', idColumn: 'id' },
  exam_category: { table: 'exam_categories', idColumn: 'id' },
  medicament: { table: 'medicaments', idColumn: 'id' },
  form_draft: { table: 'form_drafts', idColumn: 'id' },
  user: { table: 'user', idColumn: 'id' },
  user_attachment: { table: 'user_attachments', idColumn: 'id' },
  invoice: { table: 'invoice', idColumn: 'id' },
  fournisseur: { table: 'fournisseurs', idColumn: 'id' },
  commande: { table: 'commandes', idColumn: 'id' },
  commande_reception: { table: 'commande_receptions', idColumn: 'id' },
  apport: { table: 'apports', idColumn: 'id' },
  apport_remboursement: { table: 'apport_remboursements', idColumn: 'id' },
  depense: { table: 'depense', idColumn: 'id' },
  depense_categorie: { table: 'depense_categorie', idColumn: 'id' },
  salaire_config: { table: 'salaire_config', idColumn: 'id' },
  salaire_paiement: { table: 'salaire_paiement', idColumn: 'id' },
  care_unit: { table: 'care_units', idColumn: 'id' },
  service: { table: 'services', idColumn: 'id' },
  site: { table: 'sites', idColumn: 'id' },
  specialty: { table: 'specialties', idColumn: 'id' },
  fonction: { table: 'fonctions', idColumn: 'id' },
  localite: { table: 'localites', idColumn: 'id' },
  currency: { table: 'currency', idColumn: 'code' },
  email_config: { table: 'email_config', idColumn: 'id' },
  medical_unit: { table: 'medical_units', idColumn: 'id' },
  medical_act: { table: 'medical_acts', idColumn: 'id' },
  config_tarif: { table: 'config_tarifs', idColumn: 'id' },
  contact_origin: { table: 'contact_origins', idColumn: 'id' },
  insurance: { table: 'insurances', idColumn: 'id' },
  voie_type: { table: 'voie_types', idColumn: 'id' },
  attachment_type: { table: 'attachment_types', idColumn: 'id' },
  unite_stock: { table: 'unites_stock', idColumn: 'id' },
  stock_lot: { table: 'stock_lots', idColumn: 'id' },
  labo_article: { table: 'labo_articles', idColumn: 'id' },
  labo_commande: { table: 'labo_commandes', idColumn: 'id' },
  delivrance: { table: 'delivrances', idColumn: 'id' },
}

function singularize(name: string): string {
  if (name.endsWith('ies') && name.length > 3) return `${name.slice(0, -3)}y`
  if (name.endsWith('ses') && name.length > 3) return name.slice(0, -2)
  if (name.endsWith('s') && !name.endsWith('ss') && name.length > 3) return name.slice(0, -1)
  return name
}

export function getAuditSnapshotTarget(model: string): AuditSnapshotTarget | null {
  const normalized = normalizeAuditModelName(model)
  if (SNAPSHOT_TABLES[normalized]) return SNAPSHOT_TABLES[normalized]
  const singular = singularize(normalized)
  if (SNAPSHOT_TABLES[singular]) return SNAPSHOT_TABLES[singular]
  return null
}

const RESULT_ID_KEYS = ['id', 'resId', 'documentId', 'encounterId', 'patientId', 'delivranceId', 'commandeId']

const PARAM_ID_KEYS = [
  'id',
  'resId',
  'documentId',
  'document_id',
  'documentTypeId',
  'document_type_id',
  'patientId',
  'patient_id',
  'encounterId',
  'encounter_id',
  'delivranceId',
  'delivrance_id',
  'commandeId',
  'commande_id',
  'invoiceId',
  'invoice_id',
  'userId',
  'user_id',
  'prescriptionId',
  'prescription_id',
  'acteId',
  'acte_id',
  'code',
]

function scalarId(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'bigint') return value.toString()
  return null
}

function readIdFromRecord(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    if (!(key in record)) continue
    const id = scalarId(record[key])
    if (id != null) return id
  }
  return null
}

/**
 * Extrait l'identifiant de ressource d'un résultat ou des paramètres.
 * Le résultat est prioritaire (utile pour les créations), puis les paramètres.
 */
export function extractAuditResId(params: unknown, result?: unknown): string | null {
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const resultRecord = result as Record<string, unknown>
    const direct = readIdFromRecord(resultRecord, RESULT_ID_KEYS)
    if (direct != null) return direct
    const nestedUser = resultRecord.user
    if (nestedUser && typeof nestedUser === 'object' && !Array.isArray(nestedUser)) {
      const userId = readIdFromRecord(nestedUser as Record<string, unknown>, ['id'])
      if (userId != null) return userId
    }
    const nestedDelivrance = resultRecord.delivrance
    if (nestedDelivrance && typeof nestedDelivrance === 'object' && !Array.isArray(nestedDelivrance)) {
      const delivranceId = readIdFromRecord(nestedDelivrance as Record<string, unknown>, ['id'])
      if (delivranceId != null) return delivranceId
    }
  }

  if (params && typeof params === 'object' && !Array.isArray(params)) {
    return readIdFromRecord(params as Record<string, unknown>, PARAM_ID_KEYS)
  }
  return null
}

/** Extrait l'identifiant uniquement depuis les paramètres (snapshot avant). */
export function extractAuditResIdFromParams(params: unknown): string | null {
  return extractAuditResId(params, undefined)
}

function normalizeDbId(target: AuditSnapshotTarget, resId: string): string | number {
  if (target.idColumn === 'code') return resId
  if (/^-?\d+$/.test(resId)) {
    const numeric = Number(resId)
    if (Number.isSafeInteger(numeric)) return numeric
  }
  return resId
}

function asSnapshotRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/**
 * Charge une ligne de la table associée au modèle. Retourne `null` si le modèle
 * n'a pas de table associée, si la ligne n'existe pas ou si la lecture échoue
 * (une panne de snapshot ne doit jamais casser l'opération métier).
 */
export async function loadAuditSnapshot(
  model: string,
  resId: string | number | null | undefined,
): Promise<Record<string, unknown> | null> {
  if (resId == null || String(resId).trim() === '') return null
  const target = getAuditSnapshotTarget(model)
  if (!target) return null

  try {
    const datasource = container.resolve(AppDatabaseDatasource)
    const db = datasource.getInstance()
    const id = normalizeDbId(target, String(resId).trim())
    const result = await sql<Record<string, unknown>>`
      SELECT * FROM ${sql.table(target.table)}
      WHERE ${sql.ref(target.idColumn)} = ${id}
      LIMIT 1
    `.execute(db)
    return asSnapshotRecord(result.rows[0])
  } catch (error) {
    console.warn(
      `[CDE][AUDIT] Lecture du snapshot impossible (${model}#${String(resId)}):`,
      error instanceof Error ? error.message : String(error),
    )
    return null
  }
}

export function toSnapshotRecord(value: unknown): Record<string, unknown> | null {
  return asSnapshotRecord(value)
}

export { asSnapshotRecord }
