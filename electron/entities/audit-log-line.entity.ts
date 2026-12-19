import type { AuditLogLineDTO } from '../dto/audit-log.dto'

/** Entité locale `audit_log_line` (différences avant/après d'une entrée). */
export class AuditLogLineEntity {
  declare id: number
  declare log_id: string
  declare field: string
  declare old_value: string | null
  declare new_value: string | null
  declare masked: number
  declare value_type: string

  static toDto(row: AuditLogLineEntity): AuditLogLineDTO {
    return {
      field: row.field,
      oldValue: row.old_value ?? null,
      newValue: row.new_value ?? null,
      masked: Number(row.masked) === 1,
      valueType: row.value_type ?? 'string',
    }
  }

  static toDtos(rows: AuditLogLineEntity[]): AuditLogLineDTO[] {
    return rows.map(row => AuditLogLineEntity.toDto(row))
  }
}
