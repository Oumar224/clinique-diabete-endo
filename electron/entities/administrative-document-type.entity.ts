import type { AdministrativeDocumentTypeDTO } from '../dto/administrative-document.dto'

export class AdministrativeDocumentTypeEntity {
  // DB columns — declared only (plain SQL rows, not Automerge-synced).
  declare id: string
  declare code: string
  declare label: string
  declare active: number | boolean
  declare sort_order: number
  declare created_at: string

  static toDto(row: AdministrativeDocumentTypeEntity): AdministrativeDocumentTypeDTO {
    return {
      id: row.id,
      code: row.code,
      label: row.label,
      active: row.active === 1 || row.active === true,
      sortOrder: Number(row.sort_order ?? 0),
    }
  }

  static toDtos(rows: AdministrativeDocumentTypeEntity[]): AdministrativeDocumentTypeDTO[] {
    return rows.map(AdministrativeDocumentTypeEntity.toDto)
  }
}
