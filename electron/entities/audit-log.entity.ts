import type {
  AuditLogDTO,
  AuditLogMethod,
  AuditLogStatus,
} from '../dto/audit-log.dto'

/**
 * Entité locale `audit_log` (table SQLite, hors synchronisation Automerge).
 * Les colonnes restent en snake_case ; la projection DTO expose du camelCase.
 */
export class AuditLogEntity {
  declare id: string
  declare timestamp: string
  declare user_id: number | null
  declare user_nom: string | null
  declare user_prenom: string | null
  declare user_email: string | null
  declare user_role: string | null
  declare model: string
  declare res_id: string | null
  declare method: string
  declare channel: string
  declare action_label: string | null
  declare status: string
  declare error_message: string | null
  declare duration_ms: number | null
  declare metadata_json: string | null
  declare device_id: string | null
  declare synced_at: string | null

  static toDto(row: AuditLogEntity): AuditLogDTO {
    return {
      id: row.id,
      timestamp: row.timestamp,
      userId: row.user_id == null ? null : Number(row.user_id),
      userNom: row.user_nom ?? null,
      userPrenom: row.user_prenom ?? null,
      userEmail: row.user_email ?? null,
      userRole: row.user_role ?? null,
      model: row.model,
      resId: row.res_id == null ? null : String(row.res_id),
      method: row.method as AuditLogMethod,
      channel: row.channel,
      actionLabel: row.action_label ?? null,
      status: row.status as AuditLogStatus,
      errorMessage: row.error_message ?? null,
      durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
      metadataJson: row.metadata_json ?? null,
      deviceId: row.device_id ?? null,
      syncedAt: row.synced_at ?? null,
    }
  }

  static toDtos(rows: AuditLogEntity[]): AuditLogDTO[] {
    return rows.map(row => AuditLogEntity.toDto(row))
  }
}
