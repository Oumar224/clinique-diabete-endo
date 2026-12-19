export type AuditLogMethod =
  | 'create'
  | 'read'
  | 'write'
  | 'unlink'
  | 'action'
  | 'login'
  | 'logout'
  | 'access_denied'

export type AuditLogStatus = 'success' | 'error' | 'denied'

export type AuditLogExportFormat = 'csv' | 'xlsx'

export type AuditLogValueType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'array'
  | 'object'
  | 'null'

export interface AuditLogLineDTO {
  field: string
  oldValue: string | null
  newValue: string | null
  masked: boolean
  valueType: string
}

export interface AuditLogDTO {
  id: string
  timestamp: string
  userId: number | null
  userNom: string | null
  userPrenom: string | null
  userEmail: string | null
  userRole: string | null
  model: string
  resId: string | null
  method: AuditLogMethod
  channel: string
  actionLabel: string | null
  status: AuditLogStatus
  errorMessage: string | null
  durationMs: number | null
  metadataJson: string | null
  deviceId: string | null
  syncedAt: string | null
}

export interface AuditLogDetailDTO extends AuditLogDTO {
  lines: AuditLogLineDTO[]
}

export interface AuditLogListFilters {
  userId?: number | string | null
  model?: string | null
  method?: string | null
  status?: string | null
  from?: string | null
  to?: string | null
  search?: string | null
}

export interface AuditLogListQuery extends AuditLogListFilters {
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

export interface AuditLogRetentionDTO {
  days: number
}

export interface AuditActorSnapshot {
  userId?: number | null
  nom?: string | null
  prenom?: string | null
  email?: string | null
  role?: string | null
}
