import { ref } from 'vue'
import { ipcInvoke } from '@/utils/ipc'

/** Ligne de différence affichée dans le détail d'une entrée de journal. */
export interface AuditLogLine {
  field: string
  oldValue?: string | null
  newValue?: string | null
  masked?: boolean
  valueType?: string | null
}

/** Entrée telle que renvoyée par `audit-logs:list`. */
export interface AuditLogDTO {
  id: string
  timestamp?: string | null
  userId?: number | string | null
  userNom?: string | null
  userPrenom?: string | null
  userEmail?: string | null
  userRole?: string | null
  model?: string | null
  resId?: string | number | null
  method?: string | null
  channel?: string | null
  actionLabel?: string | null
  status?: string | null
  errorMessage?: string | null
  durationMs?: number | null
  metadataJson?: string | null
  deviceId?: string | null
  syncedAt?: string | null
}

/** Détail renvoyé par `audit-logs:get` (entrée + lignes avant/après). */
export interface AuditLogDetailDTO extends AuditLogDTO {
  lines?: AuditLogLine[]
}

/** Filtres envoyés au backend — noms alignés sur le contrat IPC. */
export interface AuditLogFilters {
  userId?: number | string | null
  model?: string | null
  method?: string | null
  status?: string | null
  from?: string | null
  to?: string | null
  search?: string | null
  page?: number
  pageSize?: number
}

export interface AuditLogListResult {
  items: AuditLogDTO[]
  total: number
  page: number
  pageSize: number
}

export interface AuditLogExportResult {
  success: true
  fileName: string
  contentBase64: string
}

export interface AuditLogPurgeResult {
  success: true
  deleted: number
}

export type AuditLogExportFormat = 'csv' | 'xlsx'

export const AUDIT_EXPORT_MIME: Record<AuditLogExportFormat, string> = {
  csv: 'text/csv;charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

export const DEFAULT_RETENTION_DAYS = 7

/**
 * Déclenche le téléchargement navigateur d'un fichier renvoyé en base64 par le
 * backend. Utilise un Blob + object URL quand disponible (fichiers volumineux),
 * avec repli sur une URI `data:` pour les environnements sans `createObjectURL`.
 */
export function triggerBase64Download(
  fileName: string,
  contentBase64: string,
  mimeType = 'application/octet-stream',
): void {
  if (!contentBase64) return

  let href: string
  let revoke: (() => void) | undefined

  if (
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function' &&
    typeof Blob !== 'undefined'
  ) {
    const binary = atob(contentBase64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    const blob = new Blob([bytes], { type: mimeType })
    href = URL.createObjectURL(blob)
    revoke = () => {
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(href)
    }
  } else {
    href = `data:${mimeType};base64,${contentBase64}`
  }

  const link = document.createElement('a')
  link.href = href
  link.download = fileName || 'export'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  revoke?.()
}

/** Supprime les clés vides pour ne pas envoyer de filtres inutiles au backend. */
function normalizeFilters(filters: AuditLogFilters): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue
    result[key] = value
  }
  return result
}

/** Formate un horodatage ISO pour l'affichage (fr-FR, date + heure). */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date)
}

/** Durée lisible : millisecondes sous 1 s, secondes au-delà. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} s`
}

/** Libellé lisible d'un rôle. */
export function auditRoleLabel(role: string | null | undefined): string {
  const value = String(role ?? '').toUpperCase()
  const labels: Record<string, string> = {
    ADMIN: 'Administrateur',
    MEDECIN: 'Médecin',
    SECRETAIRE: 'Secrétaire',
    PHARMACIEN: 'Pharmacien',
    COMPTABLE: 'Comptable',
    INFIRMIER: 'Infirmier',
  }
  return labels[value] ?? (role ? String(role) : '—')
}

const AUDIT_MODEL_LABELS: Record<string, string> = {
  'patients': 'Patient',
  'patient-actes': 'Acte patient',
  'patient-attachments': 'Pièce jointe patient',
  'appointments': 'Rendez-vous',
  'clinical-documents': 'Document clinique',
  'administrative-documents': 'Document administratif',
  'document-attachments': 'Pièce jointe document',
  'encounters': 'Contact',
  'stays': 'Séjour',
  'vital-signs': 'Signes vitaux',
  'vital-signs-items': 'Élément de signe vital',
  'trusted-person': 'Personne de confiance',
  'prescription': 'Ordonnance',
  'ordonnance-libre': 'Ordonnance libre',
  'plan-soins': 'Plan de soins',
  'form-draft': 'Brouillon de formulaire',
  'form-drafts': 'Brouillon de formulaire',
  'users': 'Utilisateur',
  'user-attachments': 'Pièce jointe utilisateur',
  'auth': 'Session utilisateur',
  'session': 'Session utilisateur',
  'settings': 'Paramètre',
  'identity': 'Identité de l’établissement',
  'services': 'Service',
  'specialties': 'Spécialité',
  'care-units': 'Unité de soins',
  'medical-units': 'Unité médicale',
  'sites': 'Site',
  'fonctions': 'Fonction',
  'localites': 'Localité',
  'currencies': 'Devise',
  'currency': 'Devise',
  'tarifs': 'Tarif',
  'acts': 'Acte médical',
  'doctors': 'Médecin',
  'favorites': 'Favori',
  'contact-origins': 'Origine du contact',
  'insurances': 'Assurance',
  'attachment-types': 'Type de pièce jointe',
  'voie-types': 'Voie d’administration',
  'dispositifs': 'Dispositif',
  'dispositif-types': 'Type de dispositif',
  'conservateurs': 'Conservateur',
  'email': 'E-mail',
  'invoices': 'Facture',
  'caisse': 'Caisse',
  'depense': 'Dépense',
  'apport': 'Apport',
  'salaire': 'Salaire',
  'commande': 'Commande',
  'fournisseur': 'Fournisseur',
  'stock': 'Stock',
  'unites-stock': 'Unité de stock',
  'medicament': 'Médicament',
  'dispensation': 'Dispensation',
  'labo': 'Laboratoire',
  'labo-commande': 'Commande laboratoire',
  'labo-stock': 'Stock laboratoire',
  'exam-request': 'Demande d’examen',
  'exam-request-attachments': 'Pièce jointe demande d’examen',
  'exam-results': 'Résultat d’examen',
  'exam-types': 'Type d’examen',
  'exam-categories': 'Catégorie d’examen',
  'exam-params': 'Paramètre d’examen',
  'dashboard': 'Tableau de bord',
  'export': 'Export',
  'system': 'Système',
  'audit-logs': 'Journal d’activité',
  'sync': 'Synchronisation',
  'app': 'Application',
}

/** Objet métier lisible à partir du préfixe technique du canal. */
export function auditModelLabel(model: string | null | undefined): string {
  const raw = String(model ?? '').trim()
  if (!raw) return 'Objet inconnu'
  return AUDIT_MODEL_LABELS[raw]
    ?? raw.replace(/[-_]+/g, ' ').replace(/^\w/, c => c.toUpperCase())
}

/** Objet concerné par l'activité (ex. « Patient n° 42 »). */
export function auditObjectLabel(log: Pick<AuditLogDTO, 'model' | 'resId'>): string {
  const label = auditModelLabel(log.model)
  if (log.resId === undefined || log.resId === null || String(log.resId).trim() === '') return label
  return `${label} n° ${log.resId}`
}

const ACTION_SUFFIX_LABELS: Record<string, string> = {
  sign: 'Signature',
  export: 'Export',
  'export-pdf': 'Téléchargement PDF',
  preview: 'Aperçu',
  purge: 'Purge',
  'set-retention': 'Modification de la durée de conservation',
  'get-retention': 'Consultation de la durée de conservation',
  encaisser: 'Encaissement',
  payer: 'Paiement',
  valider: 'Validation',
  validate: 'Validation',
  'validate-password': 'Modification du mot de passe',
  'terminate-contract': 'Résiliation de contrat',
  'reactivate-contract': 'Réactivation de contrat',
  upsert: 'Enregistrement',
  'sync-relations': 'Mise à jour des relations',
  list: 'Consultation',
  'list-types': 'Consultation des types',
  get: 'Consultation',
  'get-types': 'Consultation des types',
  'get-relations': 'Consultation des relations',
  find: 'Recherche',
  search: 'Recherche',
  create: 'Création',
  'create-type': 'Création d’un type',
  update: 'Modification',
  'update-type': 'Modification d’un type',
  delete: 'Suppression',
  'delete-type': 'Suppression d’un type',
  remove: 'Suppression',
  unlink: 'Suppression',
  login: 'Connexion',
  logout: 'Déconnexion',
  'send-reset-password': 'Envoi d’un lien de réinitialisation',
  'reset-password': 'Réinitialisation du mot de passe',
  import: 'Import',
  generate: 'Génération',
  upload: 'Téléversement',
  download: 'Téléchargement',
  approve: 'Approbation',
  reject: 'Rejet',
  annuler: 'Annulation',
}

/** Libellé lisible d'un type d'action (méthode backend). */
export function auditMethodLabel(method: string | null | undefined): string {
  switch (String(method ?? '').toLowerCase()) {
    case 'create': return 'Création'
    case 'read': return 'Consultation'
    case 'write': return 'Modification'
    case 'unlink': return 'Suppression'
    case 'action': return 'Action'
    case 'login': return 'Connexion'
    case 'logout': return 'Déconnexion'
    case 'access_denied': return 'Accès refusé'
    default: return 'Action'
  }
}

/** Action lisible déduite du canal et de la méthode (ex. « Création », « Signature »). */
export function auditActionLabel(log: Pick<AuditLogDTO, 'channel' | 'method' | 'actionLabel' | 'model'>): string {
  const method = String(log.method ?? '').toLowerCase()
  if (method === 'access_denied') return 'Accès refusé'
  if (method === 'login') return 'Connexion'
  if (method === 'logout') return 'Déconnexion'

  const channel = String(log.channel ?? '')
  const action = channel.includes(':') ? channel.slice(channel.indexOf(':') + 1).toLowerCase() : ''

  if (log.model === 'audit-logs') {
    if (action === 'purge') return 'Purge du journal'
    if (action === 'export') return 'Export du journal'
    if (action === 'set-retention') return 'Modification de la durée de conservation'
    if (action === 'list' || action === 'get') return 'Consultation du journal'
  }
  if (action && ACTION_SUFFIX_LABELS[action]) return ACTION_SUFFIX_LABELS[action]
  if (action) {
    if (action.startsWith('create')) return 'Création'
    if (action.startsWith('update')) return 'Modification'
    if (action.startsWith('delete') || action.startsWith('remove')) return 'Suppression'
    if (action.startsWith('get') || action.startsWith('list') || action.startsWith('find') || action.startsWith('search')) return 'Consultation'
    if (action.startsWith('export')) return 'Export'
    if (action.startsWith('sign')) return 'Signature'
    if (action.startsWith('validate')) return 'Validation'
  }

  // Entrées déjà libellées en français côté backend
  const raw = String(log.actionLabel ?? '').trim()
  if (raw && (/[éèêàçûôù ]/i.test(raw))) return raw
  return auditMethodLabel(method)
}

/** Statut lisible. */
export function auditStatusLabel(status: string | null | undefined): string {
  const value = String(status ?? '').toLowerCase()
  if (['success', 'succes', 'succès', 'ok', 'created', 'updated', 'deleted'].includes(value)) return 'Réussi'
  if (['error', 'failed', 'failure', 'echec', 'échec'].includes(value)) return 'En erreur'
  if (['denied', 'access_denied', 'refused'].includes(value)) return 'Refusé'
  return status ? String(status) : '—'
}

const FIELD_LABELS: Record<string, string> = {
  nom: 'Nom',
  prenom: 'Prénom',
  civilite: 'Civilité',
  date_naissance: 'Date de naissance',
  telephone: 'Téléphone',
  email: 'E-mail',
  adresse: 'Adresse',
  profession: 'Profession',
  nip: 'NIP',
  nir: 'NIR / NSS',
  genre: 'Genre',
  region: 'Région',
  statut: 'Statut',
  status: 'Statut',
  role: 'Rôle',
  is_active: 'Actif',
  is_validated: 'Compte validé',
  form_schema: 'Structure du formulaire',
  service_ids: 'Services associés',
  contact_types: 'Types de contact',
  acte_id_declenche: 'Acte déclencheur',
  label: 'Libellé',
  code: 'Code',
  category: 'Catégorie',
  description: 'Description',
  titre: 'Titre',
  title: 'Titre',
  montant: 'Montant',
  date: 'Date',
  heure: 'Heure',
  motif: 'Motif',
  notes: 'Notes',
  actif: 'Actif',
  password: 'Mot de passe',
  mot_de_passe: 'Mot de passe',
}

/** Libellé lisible d'un nom de champ technique. */
export function auditFieldLabel(field: string | null | undefined): string {
  const raw = String(field ?? '').trim()
  if (!raw) return '—'
  const snake = raw.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()
  if (FIELD_LABELS[snake]) return FIELD_LABELS[snake]
  if (FIELD_LABELS[raw]) return FIELD_LABELS[raw]
  return snake
    .replace(/_+/g, ' ')
    .replace(/^\w/, c => c.toUpperCase())
}

/** Options du filtre « Objet concerné » (valeurs backend → libellés français). */
export const AUDIT_MODEL_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'patients', label: 'Patients' },
  { value: 'appointments', label: 'Rendez-vous' },
  { value: 'clinical-documents', label: 'Documents cliniques' },
  { value: 'administrative-documents', label: 'Documents administratifs' },
  { value: 'encounters', label: 'Contacts / Admissions' },
  { value: 'stays', label: 'Séjours' },
  { value: 'vital-signs', label: 'Signes vitaux' },
  { value: 'prescription', label: 'Ordonnances' },
  { value: 'ordonnance-libre', label: 'Ordonnances libres' },
  { value: 'users', label: 'Utilisateurs' },
  { value: 'auth', label: 'Connexions' },
  { value: 'settings', label: 'Paramètres' },
  { value: 'invoices', label: 'Factures' },
  { value: 'labo', label: 'Laboratoire' },
  { value: 'stock', label: 'Stock / Pharmacie' },
  { value: 'audit-logs', label: 'Journal d’activité' },
  { value: 'sync', label: 'Synchronisation' },
]

/** Options du filtre « Type d'action ». */
export const AUDIT_METHOD_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'read', label: 'Consultation' },
  { value: 'create', label: 'Création' },
  { value: 'write', label: 'Modification' },
  { value: 'unlink', label: 'Suppression' },
  { value: 'action', label: 'Action métier' },
  { value: 'login', label: 'Connexion' },
  { value: 'logout', label: 'Déconnexion' },
  { value: 'access_denied', label: 'Accès refusé' },
]

/** Options du filtre « Statut ». */
export const AUDIT_STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'success', label: 'Réussi' },
  { value: 'error', label: 'En erreur' },
  { value: 'denied', label: 'Refusé' },
]

/** Type de badge Element Plus pour un statut d'activité. */
export function auditStatusType(status: string | null | undefined): 'success' | 'danger' | 'warning' | 'info' {
  const value = (status || '').toUpperCase()
  if (['SUCCESS', 'SUCCES', 'SUCCÈS', 'OK', 'CREATED', 'UPDATED', 'DELETED'].includes(value)) return 'success'
  if (['ERROR', 'FAILED', 'FAILURE', 'ECHEC', 'ÉCHEC', 'DENIED', 'ACCESS_DENIED'].includes(value)) return 'danger'
  if (['WARN', 'WARNING', 'PARTIAL'].includes(value)) return 'warning'
  return 'info'
}

/** Type de badge Element Plus pour un type d'action. */
export function auditMethodType(method: string | null | undefined): 'primary' | 'success' | 'warning' | 'danger' | 'info' {
  const value = (method || '').toLowerCase()
  if (value === 'get' || value === 'read') return 'info'
  if (value === 'post' || value === 'create' || value === 'login') return 'success'
  if (value === 'put' || value === 'patch' || value === 'write') return 'warning'
  if (value === 'delete' || value === 'unlink' || value === 'access_denied' || value === 'denied') return 'danger'
  if (value === 'logout') return 'info'
  return 'primary'
}

/** Valeur d'une ligne avant/après, masquée quand le backend l'a flaggée. */
export function auditLineValue(value: string | null | undefined, masked?: boolean): string {
  if (masked) return '[masqué]'
  if (value === undefined || value === null || value === '') return '—'
  return String(value)
}

/** Nom complet d'un utilisateur à partir des champs aplatis du DTO. */
export function auditUserLabel(log: AuditLogDTO): string {
  const name = `${log.userPrenom || ''} ${log.userNom || ''}`.trim()
  if (name) return name.toUpperCase()
  return log.userEmail || '—'
}

/**
 * État + actions du journal d'activité. Tous les appels IPC passent en mode
 * `silent` : les erreurs sont stockées dans `error` / `detailError` et affichées
 * par la vue, évitant les toasts dupliqués.
 */
export function useAuditLog() {
  const items = ref<AuditLogDTO[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(10)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const detail = ref<AuditLogDetailDTO | null>(null)
  const detailLoading = ref(false)
  const detailError = ref<string | null>(null)

  const exporting = ref(false)
  const retention = ref<number>(DEFAULT_RETENTION_DAYS)
  const retentionLoading = ref(false)
  const purging = ref(false)

  async function fetchLogs(filters: AuditLogFilters = {}): Promise<AuditLogListResult | null> {
    loading.value = true
    error.value = null
    try {
      const payload = normalizeFilters(filters)
      const result = await ipcInvoke<AuditLogListResult>('audit-logs:list', payload, { silent: true })
      items.value = Array.isArray(result?.items) ? result.items : []
      total.value = result?.total ?? 0
      page.value = result?.page ?? (typeof payload.page === 'number' ? payload.page : 1)
      pageSize.value = result?.pageSize ?? (typeof payload.pageSize === 'number' ? payload.pageSize : 10)
      return result ?? { items: [], total: 0, page: page.value, pageSize: pageSize.value }
    } catch (e) {
      error.value = (e as Error).message || 'Erreur lors du chargement du journal'
      items.value = []
      total.value = 0
      return null
    } finally {
      loading.value = false
    }
  }

  async function fetchDetail(id: string): Promise<AuditLogDetailDTO | null> {
    detailLoading.value = true
    detailError.value = null
    detail.value = null
    try {
      const result = await ipcInvoke<AuditLogDetailDTO | null>('audit-logs:get', { id }, { silent: true })
      detail.value = result ?? null
      return detail.value
    } catch (e) {
      detailError.value = (e as Error).message || 'Erreur lors du chargement du détail'
      return null
    } finally {
      detailLoading.value = false
    }
  }

  async function exportLogs(
    format: AuditLogExportFormat,
    filters: AuditLogFilters = {},
  ): Promise<boolean> {
    exporting.value = true
    error.value = null
    try {
      const result = await ipcInvoke<AuditLogExportResult>(
        'audit-logs:export',
        { format, ...normalizeFilters(filters) },
        { silent: true },
      )
      if (!result?.contentBase64) throw new Error('Fichier d’export vide')
      triggerBase64Download(result.fileName, result.contentBase64, AUDIT_EXPORT_MIME[format])
      return true
    } catch (e) {
      error.value = (e as Error).message || 'Erreur lors de l’export du journal'
      return false
    } finally {
      exporting.value = false
    }
  }

  async function fetchRetention(): Promise<number> {
    retentionLoading.value = true
    try {
      const result = await ipcInvoke<{ days?: number }>('audit-logs:get-retention', undefined, { silent: true })
      retention.value = Number.isInteger(result?.days) && (result!.days as number) > 0
        ? result!.days as number
        : DEFAULT_RETENTION_DAYS
    } catch {
      retention.value = DEFAULT_RETENTION_DAYS
    } finally {
      retentionLoading.value = false
    }
    return retention.value
  }

  async function setRetention(days: number): Promise<boolean> {
    if (!Number.isInteger(days) || days < 1) return false
    retentionLoading.value = true
    error.value = null
    try {
      const result = await ipcInvoke<{ success: true; days?: number }>(
        'audit-logs:set-retention',
        { days },
        { silent: true },
      )
      retention.value = Number.isInteger(result?.days) ? result!.days as number : days
      return true
    } catch (e) {
      error.value = (e as Error).message || 'Erreur lors de l’enregistrement de la rétention'
      return false
    } finally {
      retentionLoading.value = false
    }
  }

  /** Purge les entrées ; `null` en cas d'échec, sinon le nombre supprimé. */
  async function purge(before?: string | null): Promise<number | null> {
    purging.value = true
    error.value = null
    try {
      const params = before ? { before } : {}
      const result = await ipcInvoke<AuditLogPurgeResult>('audit-logs:purge', params, { silent: true })
      return result?.deleted ?? 0
    } catch (e) {
      error.value = (e as Error).message || 'Erreur lors de la purge du journal'
      return null
    } finally {
      purging.value = false
    }
  }

  return {
    items,
    total,
    page,
    pageSize,
    loading,
    error,
    detail,
    detailLoading,
    detailError,
    exporting,
    retention,
    retentionLoading,
    purging,
    fetchLogs,
    fetchDetail,
    exportLogs,
    fetchRetention,
    setRetention,
    purge,
  }
}
