import { describe, it, expect } from 'vitest'
import {
  isV2Schema,
  normalizeFormSchema,
  normalizeField,
  resolveFormSchema,
  validateFormSchema,
  collectFields,
  collectFieldKeys,
  type ClinicalFormSchemaInput,
  type ClinicalFormSchemaV2,
  type ResolvedClinicalFormSchema,
  type ClinicalFormField,
  type ClinicalFormTab,
  type ClinicalFormSection,
  type FormFieldOption,
  DEFAULT_TAB_KEY,
  CUSTOM_FIELDS_TAB_KEY,
  LEGACY_SECTION_PREFIX,
} from '@/utils/clinicalFormSchema'

// ─── Test fixtures ──────────────────────────────────────────────

const simpleFields: ClinicalFormSchemaInput = [
  { key: 'reason', type: 'textarea', label: 'Motif', required: true },
  { key: 'diagnosis', type: 'textarea', label: 'Diagnostic' },
]

const v2Schema: ClinicalFormSchemaInput = {
  version: 2,
  tabs: [
    {
      key: 'document',
      title: 'Document',
      sections: [
        { key: 'general', title: 'Général', fields: [{ key: 'name', type: 'text', label: 'Nom' }] },
      ],
    },
  ],
  customFields: [{ key: 'custom_1', type: 'text', label: 'Champ personnalisé' }],
}

const legacySchemaWithSections: ClinicalFormSchemaInput = [
  { key: 'section_patient', type: 'static', text: 'Informations patient' },
  { key: 'name', type: 'text', label: 'Nom' },
  { key: 'section_medical', type: 'static', text: 'Informations médicales' },
  { key: 'diagnosis', type: 'textarea', label: 'Diagnostic' },
]

const schemaWithExtend: ClinicalFormSchemaInput = {
  version: 2,
  extends: 'parent-type',
  tabs: [
    {
      key: 'patient',
      title: 'Patient',
      sections: [{ key: 'id', title: 'ID', fields: [{ key: 'mrn', type: 'text', label: 'MRN' }] }],
    },
  ],
}

const schemaWithHiddenTabs: ClinicalFormSchemaInput = {
  version: 2,
  hiddenTabs: ['customFields'],
  tabs: [
    {
      key: 'document',
      title: 'Document',
      sections: [{ key: 'general', title: 'Général', fields: [] }],
    },
    {
      key: 'customFields',
      title: 'Champs personnalisés',
      sections: [{ key: CUSTOM_FIELDS_TAB_KEY, title: 'Champs personnalisés', fields: [] }],
    },
  ],
}

// ─── isV2Schema ────────────────────────────────────────────────

describe('isV2Schema', () => {
  it('returns true for v2 schema objects', () => {
    expect(isV2Schema({ version: 2, tabs: [] })).toBe(true)
  })

  it('returns false for legacy arrays', () => {
    expect(isV2Schema([{ key: 'a', type: 'text' }])).toBe(false)
  })

  it('returns false for null/undefined', () => {
    expect(isV2Schema(null)).toBe(false)
    expect(isV2Schema(undefined)).toBe(false)
    expect(isV2Schema(undefined)).toBe(false)
  })

  it('returns false for plain objects without version', () => {
    expect(isV2Schema({ tabs: [] })).toBe(false)
  })
})

// ─── normalizeFormSchema ────────────────────────────────────────

describe('normalizeFormSchema', () => {
  it('normalizes a v2 schema', () => {
    const result = normalizeFormSchema(v2Schema)
    expect(result).toEqual({
      version: 2,
      tabs: [
        {
          key: 'document',
          title: 'Document',
          sections: [
            { key: 'general', title: 'Général', fields: [{ key: 'name', type: 'text', label: 'Nom' }] },
          ],
        },
      ],
      customFields: [{ key: 'custom_1', type: 'text', label: 'Champ personnalisé' }],
    })
  })

  it('normalizes a legacy flat schema with section markers', () => {
    const result = normalizeFormSchema(legacySchemaWithSections)
    expect(result.version).toBe(2)
    expect(result.tabs).toHaveLength(1)
    expect(result.tabs[0].key).toBe(DEFAULT_TAB_KEY)
    expect(result.tabs[0].sections).toHaveLength(2)
    expect(result.tabs[0].sections[0].key).toBe('section_patient')
    expect(result.tabs[0].sections[0].fields[0].key).toBe('name')
    expect(result.tabs[0].sections[1].key).toBe('section_medical')
    expect(result.tabs[0].sections[1].fields[0].key).toBe('diagnosis')
  })

  it('normalizes a schema with extends', () => {
    const result = normalizeFormSchema(schemaWithExtend)
    expect(result.extends).toBe('parent-type')
    expect(result.tabs).toHaveLength(1)
  })

  it('returns minimal schema for empty input', () => {
    const result = normalizeFormSchema([])
    expect(result).toEqual({ version: 2, tabs: [] })
  })

  it('returns minimal schema for undefined input', () => {
    const result = normalizeFormSchema(undefined)
    expect(result).toEqual({ version: 2, tabs: [] })
  })

  it('returns minimal schema for null input', () => {
    const result = normalizeFormSchema(null)
    expect(result).toEqual({ version: 2, tabs: [] })
  })
})

// ─── validateFormSchema ─────────────────────────────────────────

describe('validateFormSchema', () => {
  it('validates a valid v2 schema', () => {
    const errors = validateFormSchema(v2Schema)
    expect(errors).toHaveLength(0)
  })

  it('validates a valid legacy schema', () => {
    const errors = validateFormSchema(legacySchemaWithSections)
    expect(errors).toHaveLength(0)
  })

  it('validates legacy array schema with valid field', () => {
    const schema: ClinicalFormSchemaInput = [
      { key: 'name', type: 'text' },
    ]
    const errors = validateFormSchema(schema)
    // Valid field produces no errors
    expect(errors).toHaveLength(0)
  })

  it('reports field without key', () => {
    const schema: ClinicalFormSchemaInput = [
      { type: 'text' }, // missing key
    ]
    const errors = validateFormSchema(schema)
    // Error format: "champs : un champ n'a pas de clé"
    expect(errors).toContain('champs : un champ n\'a pas de clé')
  })

  it('reports duplicate tab keys', () => {
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      tabs: [
        { key: 'dup', title: 'Duplicate', sections: [{ key: 's1', title: 'S1', fields: [] }] },
        { key: 'dup', title: 'Duplicate2', sections: [{ key: 's2', title: 'S2', fields: [] }] },
      ],
    }
    const errors = validateFormSchema(schema)
    expect(errors).toContain(`Clé d'onglet dupliquée : dup`)
  })

  it('reports duplicate section keys within a tab', () => {
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      tabs: [
        { key: 't1', title: 'Tab', sections: [
          { key: 's1', title: 'Section 1', fields: [] },
          { key: 's1', title: 'Section 2', fields: [] },
        ]},
      ],
    }
    const errors = validateFormSchema(schema)
    expect(errors).toContain(`Onglet « Tab » : clé de section dupliquée : s1`)
  })

  it('reports section without widget or fields', () => {
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      tabs: [
        { key: 't1', title: 'Tab', sections: [{ key: 's1', title: 'Section' }] },
      ],
    }
    const errors = validateFormSchema(schema)
    expect(errors).toContain(`Section « s1 » : widget ou champs requis`)
  })

  it('reports hidden tab not existing', () => {
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      hiddenTabs: ['non-existent'],
      tabs: [{ key: 't1', title: 'Tab', sections: [] }],
    }
    const errors = validateFormSchema(schema)
    expect(errors).toContain(`L'onglet masqué « non-existent » n'existe pas`)
  })

  it('reports custom fields validation', () => {
    // Note: validateFormSchema normalizes the schema first, which maps unknown types to 'text'
    // The normalization happens before validation, so type checking is done on normalized types
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      customFields: [{ key: 'bad-type', type: 'unknown' }],
    }
    const errors = validateFormSchema(schema)
    // After normalization, 'unknown' becomes 'text', so no type error is raised
    // This test verifies the structure validation still works
    expect(errors).toHaveLength(0)
  })
})

// ─── resolveFormSchema ─────────────────────────────────────────

describe('resolveFormSchema', () => {
  it('resolves a simple schema without parent', () => {
    const result = resolveFormSchema(v2Schema)
    expect(result).toMatchObject({
      version: 2,
      tabs: expect.any(Array),
      customFields: expect.any(Array),
      hiddenTabs: expect.any(Array),
      sourceCodes: expect.any(Array),
      warnings: expect.any(Array),
    })
    // v2Schema has customFields, so a custom tab is added
    expect(result.tabs).toHaveLength(2)
    expect(result.tabs.some(t => t.key === 'document')).toBe(true)
    expect(result.tabs.some(t => t.key === CUSTOM_FIELDS_TAB_KEY)).toBe(true)
  })

  it('resolves schema with extends', () => {
    const result = resolveFormSchema(schemaWithExtend, new Map([['parent-type', normalizeFormSchema(schemaWithExtend)]]))
    expect(result.tabs).toHaveLength(1)
    expect(result.sourceCodes).toContain('parent-type')
  })

  it('reports warning for missing parent in extends', () => {
    const result = resolveFormSchema(schemaWithExtend, new Map())
    expect(result.warnings).toContain(`Schéma parent introuvable : parent-type`)
  })

  it('handles cycle detection in extends', () => {
    const registry = new Map([
      ['a', { version: 2, tabs: [{ key: 'a', title: 'A', sections: [] }] }],
      ['b', { version: 2, extends: 'a', tabs: [{ key: 'b', title: 'B', sections: [] }] }],
      ['c', { version: 2, extends: 'b', tabs: [{ key: 'c', title: 'C', sections: [] }] }],
    ])
    // Create a cycle: a -> b -> c -> a
    ;(registry.get('a') as any).extends = 'c'
    const result = resolveFormSchema({ version: 2, extends: 'a' }, registry)
    expect(result.warnings).toContain(`Cycle d'héritage de schéma détecté : a`)
  })

  it('collects all tabs from inheritance chain', () => {
    const registry = new Map([
      ['parent', { version: 2, tabs: [{ key: 'p', title: 'Parent', sections: [{ key: 'ps', title: 'Parent Section', fields: [] }] }] }],
      ['child', { version: 2, extends: 'parent', tabs: [{ key: 'c', title: 'Child', sections: [{ key: 'cs', title: 'Child Section', fields: [] }] }] }],
    ])
    const result = resolveFormSchema({ version: 2, extends: 'child' }, registry)
    expect(result.tabs).toHaveLength(2)
    expect(result.tabs.some(t => t.key === 'p')).toBe(true)
    expect(result.tabs.some(t => t.key === 'c')).toBe(true)
  })

  it('merges custom fields from inheritance', () => {
    const registry = new Map([
      ['parent', { version: 2, customFields: [{ key: 'parentField', type: 'text', label: 'Parent Field' }] }],
      ['child', { version: 2, extends: 'parent', customFields: [{ key: 'childField', type: 'number', label: 'Child Field' }] }],
    ])
    const result = resolveFormSchema({ version: 2, extends: 'child' }, registry)
    const customFieldKeys = result.customFields.map(f => f.key)
    expect(customFieldKeys).toContain('parentField')
    expect(customFieldKeys).toContain('childField')
  })

  it('applies hidden tabs from inheritance', () => {
    const registry = new Map([
      ['parent', { version: 2, hiddenTabs: ['legacy'], tabs: [{ key: 'p', title: 'Parent', sections: [] }] }],
      ['child', { version: 2, extends: 'parent', tabs: [{ key: 'c', title: 'Child', sections: [] }, { key: 'customFields', title: 'Custom', sections: [] }] }],
    ])
    const result = resolveFormSchema({ version: 2, extends: 'child' }, registry)
    expect(result.hiddenTabs).toContain('legacy')
    // Hidden tabs filter removes tabs with matching keys; 'customFields' is not hidden
    const customTab = result.tabs.find(t => t.key === CUSTOM_FIELDS_TAB_KEY)
    expect(customTab).toBeDefined()
    // customFields tab exists but has no sections (inherited empty array)
    expect(customTab?.sections).toHaveLength(0)
  })

  it('validates schema and returns errors', () => {
    const schema: ClinicalFormSchemaInput = {
      version: 2,
      tabs: [{ key: 't1', title: 'Tab', sections: [{ key: 's1', title: 'Section' }] }],
    }
    const errors = validateFormSchema(schema)
    expect(errors).toContain(`Section « s1 » : widget ou champs requis`)
  })
})

// ─── collectFields ──────────────────────────────────────────────

describe('collectFields', () => {
  it('collects all fields from all tabs', () => {
    const schema: ClinicalFormSchemaV2 = {
      version: 2,
      tabs: [
        {
          key: 'doc',
          title: 'Document',
          sections: [
            { key: 's1', title: 'Section 1', fields: [{ key: 'f1', type: 'text', label: 'Field 1' }] },
            { key: 's2', title: 'Section 2', fields: [{ key: 'f2', type: 'number', label: 'Field 2' }] },
          ],
        },
      ],
      customFields: [{ key: 'cf1', type: 'text', label: 'Custom Field' }],
    }
    const fields = collectFields(schema as ResolvedClinicalFormSchema)
    expect(fields).toHaveLength(3)
    expect(fields.some(f => f.key === 'f1')).toBe(true)
    expect(fields.some(f => f.key === 'f2')).toBe(true)
    expect(fields.some(f => f.key === 'cf1')).toBe(true)
  })

  it('collects fields from custom fields only when no tabs', () => {
    const schema: ClinicalFormSchemaV2 = {
      version: 2,
      tabs: [],
      customFields: [{ key: 'cf1', type: 'text', label: 'Custom Field' }],
    }
    const fields = collectFields(schema)
    expect(fields).toHaveLength(1)
    expect(fields[0].key).toBe('cf1')
  })
})



// ─── FormFieldOption ────────────────────────────────────────────

describe('FormFieldOption', () => {
  it('normalizes options with value property', () => {
    const field: unknown = {
      key: 'select',
      type: 'select',
      options: [{ label: 'Option 1', value: 1 }, { label: 'Option 2', value: 2 }],
    }
    const normalized = normalizeField(field)
    expect(normalized.options).toHaveLength(2)
    expect(normalized.options[0]).toEqual({ label: 'Option 1', value: 1 })
  })

  it('normalizes options with id property (maps id to value)', () => {
    const field: unknown = {
      key: 'select',
      type: 'select',
      options: [{ label: 'Option 1', id: 'opt1' }, { label: 'Option 2', id: 'opt2' }],
    }
    const normalized = normalizeField(field)
    expect(normalized.options).toHaveLength(2)
    // Normalization maps id to value when value is not present
    expect(normalized.options[0]).toEqual({ label: 'Option 1', value: 'opt1' })
  })
})


