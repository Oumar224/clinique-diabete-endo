import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { AuditLogService } from '../services/audit-log.service'
import type { AppRole } from '../utils/authorization'
import type {
  AuditLogExportFormat,
  AuditLogListQuery,
  AuditLogPurgeResult,
  AuditLogRetentionDTO,
} from '../dto/audit-log.dto'

/** Journal d'activité : consultation, export, purge et rétention réservés à l'ADMIN. */
const AUDIT_LOG_ADMIN_ROLES: readonly AppRole[] = ['ADMIN']

export function registerAuditLogHandlers(): void {
  const service = () => container.resolve(AuditLogService)

  createHandler('audit-logs:list', async (params: AuditLogListQuery = {}) =>
    service().list(params ?? {}), { roles: AUDIT_LOG_ADMIN_ROLES })

  createHandler('audit-logs:get', async ({ id }: { id: string }) =>
    service().getById(String(id ?? '')), { roles: AUDIT_LOG_ADMIN_ROLES })

  createHandler('audit-logs:export', async (params: AuditLogListQuery & { format?: AuditLogExportFormat } = {}) => {
    const format: AuditLogExportFormat = params.format === 'xlsx' ? 'xlsx' : 'csv'
    return service().exportLogs(format, params ?? {})
  }, { roles: AUDIT_LOG_ADMIN_ROLES })

  createHandler('audit-logs:purge', async ({ before }: { before?: string | null } = {}): Promise<AuditLogPurgeResult> => {
    const svc = service()
    const deleted = before ? await svc.purgeBefore(before) : await svc.purgeAll()
    return { success: true, deleted }
  }, { roles: AUDIT_LOG_ADMIN_ROLES })

  createHandler('audit-logs:get-retention', async (): Promise<AuditLogRetentionDTO> => {
    const days = await service().getRetentionDays()
    return { days }
  }, { roles: AUDIT_LOG_ADMIN_ROLES })

  createHandler('audit-logs:set-retention', async ({ days }: { days: number }) => {
    const svc = service()
    const saved = await svc.setRetentionDays(Number(days))
    // Applique immédiatement la nouvelle rétention
    await svc.purgeByRetention().catch(() => 0)
    return { success: true as const, days: saved }
  }, { roles: AUDIT_LOG_ADMIN_ROLES })
}
