export type BlankFormCategory = 'fiche' | 'lettre' | 'ordonnance' | 'protocole'
export type BlankFormStatus = 'draft' | 'signed'

export type BlankFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'static'
  | 'repeatable'

export interface BlankFormFieldSchema {
  key: string
  label: string
  type: BlankFormFieldType
  required?: boolean
  defaultValue?: unknown
  options?: Array<{ label: string; value: string }>
  placeholder?: string
  helpText?: string
  layout?: { width: number }
  /** Rendered as inert text for `type: 'static'`. */
  text?: string
  /** Sub-fields for `type: 'repeatable'`. */
  fields?: BlankFormFieldSchema[]
}

export interface BlankFormSectionSchema {
  key: string
  title?: string
  fields: BlankFormFieldSchema[]
}

export interface FormSchema {
  sections: BlankFormSectionSchema[]
}

export interface BlankFormTemplateDto {
  id: string
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface BlankFormDocumentDto {
  id: string
  patientId: string
  templateId: string
  templateLabel?: string
  templateCode?: string
  formData: Record<string, unknown>
  status: BlankFormStatus
  signedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateBlankFormTemplateDto {
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active?: boolean
}

export interface UpdateBlankFormTemplateDto {
  id: string
  label?: string
  description?: string | null
  category?: BlankFormCategory
  formSchema?: FormSchema
  active?: boolean
}
