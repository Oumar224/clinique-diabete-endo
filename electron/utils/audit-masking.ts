/**
 * Masquage des valeurs du journal d'audit.
 *
 * Politique :
 * - **default-deny** sur les modèles médicaux : seuls les noms de champs sont
 *   conservés, toutes les valeurs sont remplacées par `[masked]` ;
 * - les secrets (mots de passe, jetons, clés, NSS…) sont TOUJOURS masqués,
 *   quel que soit le modèle ;
 * - les modèles de configuration conservent leurs valeurs, hors motifs secrets.
 */

export const MASKED_VALUE = '[masked]'

export interface AuditMaskableLine {
  field: string
  oldValue: string | null
  newValue: string | null
  masked: boolean
  valueType: string
}

/** Normalise un nom de modèle (camelCase → snake_case, pluriel ignoré). */
export function normalizeAuditModelName(raw: string): string {
  const snake = String(raw ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
  if (!snake) return 'unknown'
  return snake
}

function singularizeModelName(name: string): string {
  if (name.endsWith('ies') && name.length > 3) return `${name.slice(0, -3)}y`
  if (name.endsWith('ses') && name.length > 3) return name.slice(0, -2)
  if (name.endsWith('s') && !name.endsWith('ss') && name.length > 3) return name.slice(0, -1)
  return name
}

/**
 * Modèles considérés comme médicaux / sensibles (formes singulières snake_case).
 * Tout ce qui n'est pas listé ici est traité comme un modèle de configuration.
 */
const MEDICAL_MODEL_NAMES = new Set<string>([
  'patient',
  'patient_attachment',
  'patient_acte',
  'patient_care',
  'patient_clinical_document',
  'trusted_person',
  'appointment',
  'encounter',
  'encounter_movement',
  'stay',
  'stay_movement',
  'vital_sign',
  'vital_sign_item',
  'prescription',
  'plan_soins',
  'plan_soin',
  'plan_soins_item',
  'ordonnance_libre',
  'dispositif',
  'dispositif_type',
  'conservateur',
  'conservateur_champ_localisation',
  'document_attachment',
  'exam_request',
  'exam_request_attachment',
  'exam_result',
  'exam_parameter',
  'exam_category',
  'exam_type',
  'labo',
  'labo_commande',
  'labo_commande_reception',
  'labo_commande_ligne',
  'labo_commande_reception_ligne',
  'labo_stock',
  'labo_article',
  'labo_mouvement_stock',
  'labo_paiement',
  'medicament',
  'form_draft',
  'clinical_document',
  'clinical_document_signature',
  'administrative_document',
])

const MEDICAL_MODEL_KEYWORDS = [
  'patient',
  'clinical',
  'vital',
  'prescription',
  'ordonnance',
  'dispositif',
  'conservateur',
  'trustedperson',
  'encounter',
  'appointment',
  'dossier',
  'consultation',
  'hospitalisation',
  'diagnostic',
  'antecedent',
  'allergie',
  'labo',
  'examrequest',
  'examresult',
]

/** Modèles de configuration/données non médicales : valeurs visibles. */
const CONFIG_MODEL_NAMES = new Set<string>([
  'setting',
  'app_setting',
  'currency',
  'site',
  'service',
  'specialty',
  'fonction',
  'localite',
  'attachment_type',
  'voie_type',
  'medical_unit',
  'email_config',
  'user',
  'user_attachment',
  'user_relation',
  'user_service',
  'user_site',
  'user_medical_unit',
  'user_specialty',
  'favorite',
  'contact_origin',
  'insurance',
  'tarif',
  'config_tarif',
  'medical_act',
  'credit',
  'salaire',
  'salaire_config',
  'depense',
  'depense_categorie',
  'caisse',
  'apport',
  'apport_remboursement',
  'commande',
  'commande_reception',
  'commande_ligne',
  'fournisseur',
  'unite_stock',
  'stock',
  'stock_lot',
  'mouvement_stock',
  'dispensation',
  'delivrance',
  'invoice',
  'paiement',
  'dashboard',
  'indicateur',
  'export',
  'identity',
  'system',
  'audit_log',
  'auth',
  'session',
  'sync',
  'app',
])

function normalizeFieldName(field: string): string {
  return String(field ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

/** Champs toujours secrets, y compris sur les modèles de configuration. */
const ALWAYS_MASKED_FIELD_EXACT = new Set<string>([
  'nss',
  'nir',
  'numsecu',
  'numerosecuritesociale',
  'securitesociale',
  'motdepasse',
  'pwd',
  'passwd',
  'password',
  'passwordhash',
  'cv',
  'cvv',
  'cvc',
  'iban',
  'bic',
  'pin',
  'otp',
])

const ALWAYS_MASKED_FIELD_SUBSTRINGS = [
  'password',
  'passwd',
  'motdepasse',
  'token',
  'secret',
  'apikey',
  'privatekey',
  'accesskey',
  'credential',
  'numerosecurite',
  'securitesociale',
  'creditcard',
  'cardnumber',
  'authorization',
]

export function isSensitiveAuditField(field: string): boolean {
  const normalized = normalizeFieldName(field)
  if (!normalized) return false
  if (ALWAYS_MASKED_FIELD_EXACT.has(normalized)) return true
  return ALWAYS_MASKED_FIELD_SUBSTRINGS.some(pattern => normalized.includes(pattern))
}

export function isMedicalAuditModel(model: string): boolean {
  const normalized = normalizeAuditModelName(model)
  const singular = singularizeModelName(normalized)
  if (CONFIG_MODEL_NAMES.has(normalized) || CONFIG_MODEL_NAMES.has(singular)) return false
  if (MEDICAL_MODEL_NAMES.has(normalized) || MEDICAL_MODEL_NAMES.has(singular)) return true
  const compact = normalized.replace(/_/g, '')
  // Les modèles inconnus dont le nom évoque clairement le domaine médical sont
  // masqués (default-deny prudent), sans basculer la configuration en masqué.
  return MEDICAL_MODEL_KEYWORDS.some(keyword => compact.includes(keyword))
}

export function shouldMaskAuditValue(model: string, field: string): boolean {
  if (isSensitiveAuditField(field)) return true
  return isMedicalAuditModel(model)
}

/** Masque une ligne de diff selon le modèle et le nom du champ. */
export function maskAuditLine(
  model: string,
  line: AuditMaskableLine,
): AuditMaskableLine {
  const shouldMask = shouldMaskAuditValue(model, line.field)
  if (!shouldMask) {
    return {
      field: line.field,
      oldValue: line.oldValue ?? null,
      newValue: line.newValue ?? null,
      masked: Boolean(line.masked),
      valueType: line.valueType || 'string',
    }
  }

  return {
    field: line.field,
    oldValue: line.oldValue == null ? null : MASKED_VALUE,
    newValue: line.newValue == null ? null : MASKED_VALUE,
    masked: true,
    valueType: line.valueType || 'string',
  }
}

export function maskAuditLines<T extends AuditMaskableLine>(
  model: string,
  lines: readonly T[],
): Array<Omit<T, 'masked'> & { masked: boolean }> {
  return lines.map(line => maskAuditLine(model, line) as Omit<T, 'masked'> & { masked: boolean })
}
