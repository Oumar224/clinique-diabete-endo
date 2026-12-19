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

/** Type de badge Element Plus pour un statut d'activité. */
export function auditStatusType(status: string | null | undefined): 'success' | 'danger' | 'warning' | 'info' {
  const value = (status || '').toUpperCase()
  if (['SUCCESS', 'SUCCES', 'OK', 'CREATED', 'UPDATED', 'DELETED'].includes(value)) return 'success'
  if (['ERROR', 'FAILED', 'FAILURE', 'ECHEC', 'DENIED'].includes(value)) return 'danger'
  if (['WARN', 'WARNING', 'PARTIAL'].includes(value)) return 'warning'
  return 'info'
}

/** Type de badge Element Plus pour une méthode HTTP / canal. */
export function auditMethodType(method: string | null | undefined): 'primary' | 'success' | 'warning' | 'danger' | 'info' {
  const value = (method || '').toUpperCase()
  if (value === 'GET') return 'info'
  if (value === 'POST') return 'success'
  if (value === 'PUT' || value === 'PATCH') return 'warning'
  if (value === 'DELETE') return 'danger'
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
