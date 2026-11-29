import type {
  BlankFormCategory,
  BlankFormTemplateDto,
  FormSchema,
} from '../dto/blank-form.dto'

function parseSchema(raw: string | null | undefined): FormSchema {
  if (!raw) return { sections: [] }
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { sections: [] }
    const sections = (value as { sections?: unknown }).sections
    if (!Array.isArray(sections)) return { sections: [] }
    const allSectionsValid = sections.every(
      (section) =>
        section !== null &&
        typeof section === 'object' &&
        Array.isArray((section as { fields?: unknown }).fields),
    )
    if (!allSectionsValid) return { sections: [] }
    return { sections: sections as FormSchema['sections'] }
  } catch {
    return { sections: [] }
  }
}

export class BlankFormTemplateEntity {
  // DB columns — declared only (plain SQL rows, not Automerge-synced).
  declare id: string
  declare code: string
  declare label: string
  declare description: string | null
  declare category: BlankFormCategory
  declare form_schema: string
  declare active: number | boolean
  declare created_at: string
  declare updated_at: string

  static toDto(row: BlankFormTemplateEntity): BlankFormTemplateDto {
    return {
      id: row.id,
      code: row.code,
      label: row.label,
      description: row.description ?? null,
      category: row.category,
      formSchema: parseSchema(row.form_schema),
      active: row.active === 1 || row.active === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  static toDtos(rows: BlankFormTemplateEntity[]): BlankFormTemplateDto[] {
    return rows.map(BlankFormTemplateEntity.toDto)
  }
}
