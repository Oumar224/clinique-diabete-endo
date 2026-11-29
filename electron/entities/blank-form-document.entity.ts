import type {
  BlankFormDocumentDto,
  BlankFormStatus,
} from '../dto/blank-form.dto'

function parseData(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {}
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function parseStatus(value: string): BlankFormStatus {
  return value === 'signed' ? 'signed' : 'draft'
}

export class BlankFormDocumentEntity {
  // DB columns — declared only (plain SQL rows, not Automerge-synced).
  declare id: string
  declare patient_id: string | null
  declare template_id: string
  declare form_data: string
  declare status: string
  declare signed_at: string | null
  declare created_at: string
  declare updated_at: string

  // Joined fields (populated by SQL JOIN queries).
  declare template_label?: string | null
  declare template_code?: string | null

  static toDto(row: BlankFormDocumentEntity): BlankFormDocumentDto {
    return {
      id: row.id,
      patientId: row.patient_id == null ? '' : String(row.patient_id),
      templateId: row.template_id,
      templateLabel: row.template_label ?? undefined,
      templateCode: row.template_code ?? undefined,
      formData: parseData(row.form_data),
      status: parseStatus(row.status),
      signedAt: row.signed_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  static toDtos(rows: BlankFormDocumentEntity[]): BlankFormDocumentDto[] {
    return rows.map(BlankFormDocumentEntity.toDto)
  }
}
