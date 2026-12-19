export type AdministrativeDocumentStatus = 'draft' | 'signed'

export interface AdministrativeDocumentTypeDTO {
  id: string
  code: string
  label: string
  active: boolean
  sortOrder: number
}

export interface AdministrativeDocumentDTO {
  id: string
  documentNumber: string
  typeCode: string | null
  typeLabel: string | null
  subject: string
  bodyHtml: string
  status: AdministrativeDocumentStatus
  signedAt: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
}
