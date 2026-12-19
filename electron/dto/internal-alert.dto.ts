export type InternalAlertSeverity = 'info' | 'warning' | 'critical'

export interface InternalAlertDTO {
  id: string
  title: string
  message: string
  severity: InternalAlertSeverity
  targetRoles: string[]
  targetUserIds: number[]
  createdBy: number | null
  createdByName: string | null
  createdAt: string
  expiresAt: string | null
  isActive: boolean
  read: boolean
  readAt: string | null
}

export interface CreateInternalAlertParams {
  title: string
  message: string
  severity?: InternalAlertSeverity
  targetRoles?: string[]
  targetUserIds?: number[]
  expiresAt?: string | null
}
