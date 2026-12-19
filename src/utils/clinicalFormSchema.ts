/**
 * Schema v2 utilities for schema-driven clinical documents.
 *
 * This module is intentionally pure (no Vue, no IPC). Both the renderer and
 * the admin builder use the same contract, and the backend mirrors it in
 * `electron/dto/clinical-document-type.dto.ts`.
 *
 * - Legacy `form_schema` values are flat field arrays (migration 130 produces
 *   `static` `section_*` markers and may still use the old `name` key).
 * - v2 values are objects: `{ version: 2, extends?, hiddenTabs?, tabs?, customFields? }`.
 */

export type ClinicalFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'autocomplete'
  | 'static'
  | 'repeatable'
  | 'group'

export interface FormFieldValidator {
  type: string
  params?: any
}

export interface FormFieldOption {
  label: string
  value: any
}

export interface ClinicalFormField {
  key: string
  label?: string
  type: ClinicalFormFieldType
  required?: boolean
  defaultValue?: any
  options?: FormFieldOption[]
  placeholder?: string
  helpText?: string
  validators?: FormFieldValidator[]
  conditional?: { field: string; value: any }
  layout?: { width?: number }
  /** Inert text for `static` fields (notices, warnings). */
  text?: string
  /** Nested fields for `repeatable` / `group` fields. */
  fields?: ClinicalFormField[]
  /** Registered composite widget rendered instead of a standard field. */
  widget?: string
  /** Extra props forwarded to the widget. */
  props?: Record<string, unknown>
}

export interface ClinicalFormSection {
  key: string
  title?: string
  /** Registered widget key (renders `form-widgets/registry` component). */
  widget?: string
  fields?: ClinicalFormField[]
  props?: Record<string, unknown>
}

export interface ClinicalFormTab {
  key: string
  title: string
  icon?: string
  sections: ClinicalFormSection[]
}

export interface ClinicalFormSchemaV2 {
  version: 2
  /** Code of a parent document type to inherit tabs from. */
  extends?: string
  /** Tab keys to hide from the inherited schema. */
  hiddenTabs?: string[]
  tabs?: ClinicalFormTab[]
  /** Fields appended to every resolved schema. */
  customFields?: ClinicalFormField[]
}

export type ClinicalFormSchemaInput =
  | ClinicalFormField[]
  | ClinicalFormSchemaV2
  | null
  | undefined
  | unknown

/** A document type as needed to build the inheritance registry. */
export interface ClinicalFormSchemaSource {
  code?: string
  formSchema?: unknown
}

export interface ResolvedClinicalFormSchema {
  version: 2
  extends?: string
  /** Inherited + own tabs, with hidden tabs already removed. */
  tabs: ClinicalFormTab[]
  /** Inherited + own custom fields (deduped, child wins). */
  customFields: ClinicalFormField[]
  /** Effective hidden tab keys. */
  hiddenTabs: string[]
  /** Codes in the inheritance chain (parent first, child last). */
  sourceCodes: string[]
  /** Non-blocking issues (missing parent, inheritance cycle…). */
  warnings: string[]
}

export const DEFAULT_TAB_KEY = 'document'
export const CUSTOM_FIELDS_TAB_KEY = 'customFields'
export const LEGACY_SECTION_PREFIX = 'section_'

const FIELD_TYPES: ReadonlySet<string> = new Set<ClinicalFormFieldType>([
  'text', 'textarea', 'number', 'date', 'select', 'radio', 'checkbox',
  'autocomplete', 'static', 'repeatable', 'group',
])

/** True for a v2 schema object (legacy values are plain arrays). */
export function isV2Schema(value: unknown): value is ClinicalFormSchemaV2 {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && (value as { version?: unknown }).version === 2
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {}
}

function asArray(value: unknown): any[] {
  return Array.isArray(value) ? value : []
}

/** Normalize one field, accepting legacy aliases (`name`, `choices`, …). */
export function normalizeField(raw: unknown): ClinicalFormField {
  const f = asRecord(raw)
  const key = String(f.key ?? f.name ?? f.id ?? '').trim()
  const type = FIELD_TYPES.has(f.type) ? (f.type as ClinicalFormFieldType) : 'text'
  const field: ClinicalFormField = { key, type }

  if (f.label != null) field.label = String(f.label)
  if (f.required != null) field.required = Boolean(f.required)
  if (f.defaultValue !== undefined) field.defaultValue = f.defaultValue
  if (f.placeholder != null) field.placeholder = String(f.placeholder)
  if (f.helpText != null) field.helpText = String(f.helpText)
  if (f.text != null) field.text = String(f.text)
  if (f.widget != null) field.widget = String(f.widget)
  if (f.props != null && typeof f.props === 'object') field.props = { ...f.props }

  const options = asArray(f.options ?? f.choices)
  if (options.length > 0) {
    field.options = options
      .map((opt: any) => {
        const o = asRecord(opt)
        const value = o.value !== undefined ? o.value : o.id
        return { label: String(o.label ?? o.name ?? String(value ?? '')), value }
      })
      .filter((opt: FormFieldOption) => opt.value !== undefined)
  }

  const validators = asArray(f.validators).map((v: any) => asRecord(v))
  if (validators.length > 0) {
    field.validators = validators.map((v) => ({
      type: String(v.type ?? ''),
      ...(v.params !== undefined ? { params: v.params } : {}),
    }))
  }

  if (f.conditional && typeof f.conditional === 'object') {
    const c = asRecord(f.conditional)
    if (c.field != null) field.conditional = { field: String(c.field), value: c.value }
  }

  const width = asRecord(f.layout).width
  if (width != null) field.layout = { width: Number(width) }

  const nested = asArray(f.fields)
  if (nested.length > 0) field.fields = nested.map(normalizeField)

  return field
}

function normalizeSection(raw: unknown): ClinicalFormSection {
  const s = asRecord(raw)
  const key = String(s.key ?? s.name ?? '').trim()
  const section: ClinicalFormSection = { key }
  if (s.title != null) section.title = String(s.title)
  if (s.widget != null) section.widget = String(s.widget)
  if (s.props != null && typeof s.props === 'object') section.props = { ...s.props }
  const fields = asArray(s.fields).map(normalizeField)
  if (fields.length > 0 || s.fields !== undefined) section.fields = fields
  return section
}

function normalizeTab(raw: unknown): ClinicalFormTab {
  const t = asRecord(raw)
  const sections = asArray(t.sections).map(normalizeSection)
  return {
    key: String(t.key ?? t.name ?? '').trim(),
    title: String(t.title ?? t.label ?? t.key ?? 'Section'),
    ...(t.icon != null ? { icon: String(t.icon) } : {}),
    sections: sections.length > 0 ? sections : [{ key: `${String(t.key ?? 'section')}-content`, fields: [] }],
  }
}

/**
 * Turn a legacy flat schema (or an already-v2 schema) into a normalized v2 object.
 * Legacy `static section_*` fields become section boundaries; fields before the
 * first marker land in a `__document` section of the `document` tab.
 */
export function normalizeFormSchema(input: ClinicalFormSchemaInput): ClinicalFormSchemaV2 {
  if (isV2Schema(input)) {
    const tabs = asArray(input.tabs).map(normalizeTab)
    return {
      version: 2,
      ...(input.extends ? { extends: String(input.extends) } : {}),
      ...(input.hiddenTabs ? { hiddenTabs: asArray(input.hiddenTabs).map(String) } : {}),
      tabs,
      ...(input.customFields !== undefined
        ? { customFields: asArray(input.customFields).map(normalizeField) }
        : {}),
    }
  }

  const fields = asArray(input).map(normalizeField)
  const sections: ClinicalFormSection[] = []
  let current: ClinicalFormSection | null = null

  for (const field of fields) {
    const isSectionMarker =
      field.type === 'static' && field.key.startsWith(LEGACY_SECTION_PREFIX)
    if (isSectionMarker) {
      current = {
        key: field.key,
        title: field.text || field.label || 'Section',
        fields: [],
      }
      sections.push(current)
      continue
    }
    if (!current) {
      current = { key: '__document', fields: [] }
      sections.push(current)
    }
    current.fields!.push(field)
  }

  const tabs: ClinicalFormTab[] = sections.length > 0
    ? [{ key: DEFAULT_TAB_KEY, title: 'Document', sections }]
    : []

  return { version: 2, tabs }
}

function cloneTab(tab: ClinicalFormTab): ClinicalFormTab {
  return JSON.parse(JSON.stringify(tab)) as ClinicalFormTab
}

function mergeTabs(parent: ClinicalFormTab[], child: ClinicalFormTab[]): ClinicalFormTab[] {
  const result = parent.map(cloneTab)
  const byKey = new Map(result.map((t, i) => [t.key, i]))

  for (const tab of child) {
    const idx = byKey.get(tab.key)
    if (idx === undefined) {
      byKey.set(tab.key, result.length)
      result.push(cloneTab(tab))
      continue
    }
    // Same tab key: merge sections by key, child sections win on conflicts.
    const merged = cloneTab(tab)
    const sectionByKey = new Map(result[idx].sections.map((s, i) => [s.key, i]))
    for (const section of merged.sections) {
      const sIdx = sectionByKey.get(section.key)
      if (sIdx === undefined) {
        sectionByKey.set(section.key, result[idx].sections.length)
        result[idx].sections.push(section)
      } else {
        result[idx].sections[sIdx] = section
      }
    }
    if (merged.icon) result[idx].icon = merged.icon
  }
  return result
}

function mergeFields(
  parent: ClinicalFormField[],
  child: ClinicalFormField[],
): ClinicalFormField[] {
  const map = new Map<string, ClinicalFormField>()
  for (const f of parent) map.set(f.key, f)
  for (const f of child) map.set(f.key, f)
  return [...map.values()]
}

/**
 * Resolve `extends` / `hiddenTabs` / `customFields` against a registry of
 * normalized schemas keyed by document type code.
 */
export function resolveFormSchema(
  input: ClinicalFormSchemaInput,
  registry: Map<string, ClinicalFormSchemaV2> = new Map(),
): ResolvedClinicalFormSchema {
  const own = normalizeFormSchema(input)
  const warnings: string[] = []
  const sourceCodes: string[] = []

  let tabs: ClinicalFormTab[] = (own.tabs != null ? own.tabs : []).map(cloneTab)
  let customFields: ClinicalFormField[] = (own.customFields ?? []).map((f) => ({ ...f }))
  const hiddenTabs = new Set(own.hiddenTabs ?? [])

  const chain: ClinicalFormSchemaV2[] = [own]
  const seen = new Set<string>()
  let cursor: ClinicalFormSchemaV2 | undefined = own
  while (cursor?.extends) {
    const parentCode = cursor.extends
    if (seen.has(parentCode)) {
      warnings.push(`Cycle d'héritage de schéma détecté : ${parentCode}`)
      break
    }
    seen.add(parentCode)
    const parent = registry.get(parentCode)
    if (!parent) {
      warnings.push(`Schéma parent introuvable : ${parentCode}`)
      break
    }
    chain.unshift(parent)
    cursor = parent
  }

  // Apply schemas from the oldest ancestor down to the child.
  for (const schema of chain) {
    sourceCodes.push(schema.extends ?? '')
    // `own` is already in `tabs` — only ancestors need merging.
    if (schema === own) continue
    tabs = mergeTabs(schema.tabs ?? [], tabs)
    customFields = mergeFields(schema.customFields ?? [], customFields)
    for (const key of schema.hiddenTabs ?? []) hiddenTabs.add(key)
  }
  // The child's own code has no `extends` key; record it as a source.
  if (sourceCodes.length === 0 || sourceCodes[sourceCodes.length - 1] === '') {
    sourceCodes[sourceCodes.length - 1] = ''
  }

  tabs = tabs.filter(tab => !hiddenTabs.has(tab.key))

  if (customFields.length > 0) {
    const customTab: ClinicalFormTab = {
      key: CUSTOM_FIELDS_TAB_KEY,
      title: 'Champs personnalisés',
      sections: [{ key: CUSTOM_FIELDS_TAB_KEY, title: 'Champs personnalisés', fields: customFields }],
    }
    const existing = tabs.findIndex(t => t.key === CUSTOM_FIELDS_TAB_KEY)
    if (existing >= 0) tabs[existing] = customTab
    else tabs.push(customTab)
  }

  return {
    version: 2,
    ...(own.extends ? { extends: own.extends } : {}),
    tabs,
    customFields,
    hiddenTabs: [...hiddenTabs],
    sourceCodes: sourceCodes.filter(Boolean),
    warnings,
  }
}

/** Build the inheritance registry from document type DTOs. */
export function buildSchemaRegistry(
  sources: ClinicalFormSchemaSource[],
): Map<string, ClinicalFormSchemaV2> {
  const registry = new Map<string, ClinicalFormSchemaV2>()
  for (const source of sources ?? []) {
    if (!source?.code) continue
    registry.set(source.code, normalizeFormSchema(source.formSchema))
  }
  return registry
}

/** Resolve the schema of a single document type against all known types. */
export function resolveForType(
  source: ClinicalFormSchemaSource | null | undefined,
  sources: ClinicalFormSchemaSource[],
): ResolvedClinicalFormSchema {
  return resolveFormSchema(source?.formSchema, buildSchemaRegistry(sources))
}

/** All fields across all (visible) tabs and custom fields. */
export function collectFields(schema: ResolvedClinicalFormSchema | ClinicalFormSchemaV2): ClinicalFormField[] {
  const base = 'tabs' in schema ? schema : normalizeFormSchema(schema)
  const fields: ClinicalFormField[] = []
  for (const tab of base.tabs ?? []) {
    for (const section of tab.sections ?? []) {
      fields.push(...(section.fields ?? []))
    }
  }
  fields.push(...(base.customFields ?? []))
  return fields
}

/** Set of every field key exposed by a resolved/v2 schema. */
export function collectFieldKeys(
  schema: ResolvedClinicalFormSchema | ClinicalFormSchemaV2,
): Set<string> {
  return new Set(collectFields(schema).map(f => f.key).filter(Boolean))
}

/** Structural validation. Returns a list of human-readable errors (empty = valid). */
export function validateFormSchema(input: ClinicalFormSchemaInput): string[] {
  const errors: string[] = []
  if (!isV2Schema(input)) {
    if (!Array.isArray(input)) errors.push('Le schéma doit être un tableau ou un schéma v2')
    else validateFields(input, 'champs', errors)
    return errors
  }

  const schema = normalizeFormSchema(input)
  const tabKeys = new Set<string>()
  for (const tab of schema.tabs ?? []) {
    if (!tab.key) errors.push("Un onglet n'a pas de clé")
    if (tabKeys.has(tab.key)) errors.push(`Clé d'onglet dupliquée : ${tab.key}`)
    tabKeys.add(tab.key)
    const sectionKeys = new Set<string>()
    for (const section of tab.sections ?? []) {
      if (!section.key) errors.push(`Onglet « ${tab.title} » : une section n'a pas de clé`)
      if (sectionKeys.has(section.key)) {
        errors.push(`Onglet « ${tab.title} » : clé de section dupliquée : ${section.key}`)
      }
      sectionKeys.add(section.key)
      if (!section.widget && !section.fields) {
        errors.push(`Section « ${section.key} » : widget ou champs requis`)
      }
      if (section.fields) validateFields(section.fields, `section « ${section.key} »`, errors)
    }
  }
  if (schema.customFields) validateFields(schema.customFields, 'champs personnalisés', errors)
  for (const key of schema.hiddenTabs ?? []) {
    if (!tabKeys.has(key)) errors.push(`L'onglet masqué « ${key} » n'existe pas`)
  }
  return errors
}

function validateFields(fields: ClinicalFormField[], context: string, errors: string[]): void {
  const keys = new Set<string>()
  for (const field of fields) {
    if (!field.key) errors.push(`${context} : un champ n'a pas de clé`)
    if (keys.has(field.key)) errors.push(`${context} : clé de champ dupliquée : ${field.key}`)
    keys.add(field.key)
    if (!FIELD_TYPES.has(field.type)) errors.push(`${context} : type inconnu « ${field.type} »`)
    if (['select', 'radio', 'checkbox', 'autocomplete'].includes(field.type)
      && (!field.options || field.options.length === 0)) {
      errors.push(`${context} : le champ « ${field.key} » nécessite des options`)
    }
    if (field.fields) validateFields(field.fields, `champ « ${field.key} »`, errors)
  }
}
