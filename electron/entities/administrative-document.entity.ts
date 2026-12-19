import type {
  AdministrativeDocumentDTO,
  AdministrativeDocumentStatus,
} from '../dto/administrative-document.dto'

function parseStatus(value: string): AdministrativeDocumentStatus {
  return value === 'signed' ? 'signed' : 'draft'
}

export class AdministrativeDocumentEntity {
  // DB columns — declared only (plain SQL rows, not Automerge-synced).
  declare id: string
  declare document_number: string
  declare type_code: string | null
  declare subject: string
  declare body_html: string
  declare status: string
  declare signed_at: string | null
  declare created_by: string | null
  declare created_at: string
  declare updated_at: string

  // Joined field (populated by SQL JOIN queries).
  declare type_label?: string | null

  static toDto(row: AdministrativeDocumentEntity): AdministrativeDocumentDTO {
    return {
      id: row.id,
      documentNumber: row.document_number,
      typeCode: row.type_code ?? null,
      typeLabel: row.type_label ?? null,
      subject: row.subject,
      bodyHtml: row.body_html,
      status: parseStatus(row.status),
      signedAt: row.signed_at ?? null,
      createdBy: row.created_by == null ? null : String(row.created_by),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  static toDtos(rows: AdministrativeDocumentEntity[]): AdministrativeDocumentDTO[] {
    return rows.map(AdministrativeDocumentEntity.toDto)
  }
}
