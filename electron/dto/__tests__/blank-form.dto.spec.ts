import { describe, it, expect } from 'vitest'
import { BlankFormTemplateEntity } from '../../entities/blank-form-template.entity'
import { BlankFormDocumentEntity } from '../../entities/blank-form-document.entity'

function templateRow(overrides: Partial<BlankFormTemplateEntity> = {}): BlankFormTemplateEntity {
  return {
    id: 'tpl-1',
    code: 'fiche-pratique-hdj',
    label: 'Fiche pratique HDJ',
    description: null,
    category: 'fiche',
    form_schema: '{"sections":[]}',
    active: 1,
    created_at: '2026-11-28 08:00:00',
    updated_at: '2026-11-28 08:00:00',
    ...overrides,
  }
}

function documentRow(overrides: Partial<BlankFormDocumentEntity> = {}): BlankFormDocumentEntity {
  return {
    id: 'doc-1',
    patient_id: '7',
    template_id: 'tpl-1',
    form_data: '{"nom":"Doe"}',
    status: 'signed',
    signed_at: '2026-11-28 09:00:00',
    created_at: '2026-11-28 08:00:00',
    updated_at: '2026-11-28 09:00:00',
    ...overrides,
  }
}

describe('blank-form entities', () => {
  it('maps a template row to the camelCase DTO and parses its JSON schema', () => {
    const schema = { sections: [{ key: 'identite', title: 'Identité', fields: [] }] }
    const dto = BlankFormTemplateEntity.toDto(
      templateRow({ form_schema: JSON.stringify(schema) }),
    )
    expect(dto).toEqual({
      id: 'tpl-1',
      code: 'fiche-pratique-hdj',
      label: 'Fiche pratique HDJ',
      description: null,
      category: 'fiche',
      formSchema: schema,
      active: true,
      createdAt: '2026-11-28 08:00:00',
      updatedAt: '2026-11-28 08:00:00',
    })
  })

  it('maps a document row with joined template fields and parsed form data', () => {
    const dto = BlankFormDocumentEntity.toDto(
      documentRow({
        template_label: 'Fiche pratique HDJ',
        template_code: 'fiche-pratique-hdj',
      }),
    )
    expect(dto.formData).toEqual({ nom: 'Doe' })
    expect(dto.templateLabel).toBe('Fiche pratique HDJ')
    expect(dto.templateCode).toBe('fiche-pratique-hdj')
    expect(dto.status).toBe('signed')
  })

  it('falls back to empty sections for invalid or malformed schemas', () => {
    expect(BlankFormTemplateEntity.toDto(templateRow({ form_schema: '{bad json' })).formSchema)
      .toEqual({ sections: [] })
    expect(BlankFormTemplateEntity.toDto(templateRow({ form_schema: '42' })).formSchema)
      .toEqual({ sections: [] })
    expect(BlankFormTemplateEntity.toDto(templateRow({ form_schema: '{"sections":"nope"}' })).formSchema)
      .toEqual({ sections: [] })
    expect(BlankFormTemplateEntity.toDto(templateRow({ form_schema: '{"sections":[null]}' })).formSchema)
      .toEqual({ sections: [] })
    expect(BlankFormTemplateEntity.toDto(
      templateRow({ form_schema: '{"sections":[{"key":"x","fields":"nope"}]}' }),
    ).formSchema).toEqual({ sections: [] })
  })

  it('treats both 0 and false as inactive', () => {
    expect(BlankFormTemplateEntity.toDto(templateRow({ active: 0 })).active).toBe(false)
    expect(BlankFormTemplateEntity.toDto(templateRow({ active: false })).active).toBe(false)
    expect(BlankFormTemplateEntity.toDto(templateRow({ active: 1 })).active).toBe(true)
    expect(BlankFormTemplateEntity.toDto(templateRow({ active: true })).active).toBe(true)
  })

  it('maps lists of rows through toDtos', () => {
    const templates = BlankFormTemplateEntity.toDtos([
      templateRow({ id: 't1', active: 1 }),
      templateRow({ id: 't2', active: false }),
    ])
    expect(templates.map((dto) => dto.id)).toEqual(['t1', 't2'])
    expect(templates.map((dto) => dto.active)).toEqual([true, false])

    const documents = BlankFormDocumentEntity.toDtos([
      documentRow({ id: 'd1', status: 'signed' }),
      documentRow({ id: 'd2', status: 'draft' }),
    ])
    expect(documents.map((dto) => dto.id)).toEqual(['d1', 'd2'])
    expect(documents.map((dto) => dto.status)).toEqual(['signed', 'draft'])
  })

  it('falls back to empty form data for invalid or non-object JSON', () => {
    expect(BlankFormDocumentEntity.toDto(documentRow({ form_data: '{bad' })).formData).toEqual({})
    expect(BlankFormDocumentEntity.toDto(documentRow({ form_data: '[1,2]' })).formData).toEqual({})
    expect(BlankFormDocumentEntity.toDto(documentRow({ form_data: 'null' })).formData).toEqual({})
  })

  it('does not fabricate a patient id when patient_id is absent', () => {
    const dto = BlankFormDocumentEntity.toDto(documentRow({ patient_id: null }))
    expect(dto.patientId).not.toBe('null')
    expect(dto.patientId).not.toBe('undefined')
  })

  it('normalizes unrecognized statuses to draft', () => {
    expect(BlankFormDocumentEntity.toDto(documentRow({ status: 'archived' })).status).toBe('draft')
  })
})
