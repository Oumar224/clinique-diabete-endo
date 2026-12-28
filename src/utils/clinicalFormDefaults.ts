import { createDefaultFormData as createCrhDefaults } from '@/types/crh-diabete'
import { createDefaultFormData as createCrcDefaults } from '@/types/crc-diabete'

type PlainObject = Record<string, any>

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clone<T>(value: T): T {
  if (value === undefined) return value
  return JSON.parse(JSON.stringify(value)) as T
}

/** Deep merge incoming data with schema defaults; arrays stay arrays and existing values win. */
function mergeDefaults(defaults: any, incoming: any): any {
  if (Array.isArray(defaults)) {
    return Array.isArray(incoming) ? clone(incoming) : clone(defaults)
  }
  if (isPlainObject(defaults)) {
    const out: PlainObject = {}
    const src = isPlainObject(incoming) ? incoming : {}
    for (const key of Object.keys(defaults)) {
      out[key] = mergeDefaults(defaults[key], src[key])
    }
    for (const key of Object.keys(src)) {
      if (!(key in out)) out[key] = clone(src[key])
    }
    return out
  }
  return incoming === undefined ? defaults : incoming
}

function normalizeLegacyBeforeMerge(input: PlainObject): void {
  const mv = input.modeVieAtcd
  if (!isPlainObject(mv)) return
  if (!Array.isArray(mv.allergies)) {
    mv.allergies = typeof mv.allergies === 'string' && mv.allergies.trim() !== ''
      ? [{ libelle: mv.allergies.trim(), type: 'Autre' }]
      : []
  }
  if (!Array.isArray(mv.antecedents)) {
    mv.antecedents = typeof mv.antecedents === 'string' && mv.antecedents.trim() !== ''
      ? [{ libelle: mv.antecedents.trim(), annee: '', type: 'Familiale' }]
      : []
  }
}

/**
 * Normalize v2 CRH/CRC document data with the same defaults as the legacy
 * dedicated forms. Other document types are returned untouched.
 */
export function normalizeClinicalFormData(
  documentTypeCode: string | null | undefined,
  raw: Record<string, any> | null | undefined,
): Record<string, any> {
  const input = isPlainObject(raw) ? clone(raw) : {}
  const code = documentTypeCode ?? ''
  const isCrh = code.startsWith('CRH_')
  const isCrc = code.startsWith('CRC_')
  if (!isCrh && !isCrc) return input

  normalizeLegacyBeforeMerge(input)
  const defaults = (isCrc ? createCrcDefaults() : createCrhDefaults()) as Record<string, any>
  const merged = mergeDefaults(defaults, input) as Record<string, any>

  const mv = merged.modeVieAtcd
  if (Array.isArray(mv.antecedents) && mv.antecedents.length === 0) {
    const legacyMedicaux = mv.antecedentsMedicaux
    if (typeof legacyMedicaux === 'string' && legacyMedicaux.trim() !== '') {
      mv.antecedents = [{ libelle: legacyMedicaux.trim(), annee: '', type: 'Familiale' }]
    }
  }
  delete mv.antecedentsMedicaux
  return merged
}
