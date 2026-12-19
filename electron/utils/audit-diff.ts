import type { AuditLogValueType } from '../dto/audit-log.dto'

/**
 * Calcul des différences avant/après pour le journal d'audit.
 * Seuls les champs réellement modifiés produisent une ligne ; les valeurs
 * longues sont tronquées pour borner la taille stockée.
 */

export const DEFAULT_AUDIT_MAX_VALUE_LENGTH = 500

export interface AuditDiffOptions {
  maxValueLength?: number
  ignoreFields?: readonly string[]
}

export interface AuditValueChange {
  field: string
  oldValue: string | null
  newValue: string | null
  valueType: AuditLogValueType
}

function normalizeMaxLength(maxValueLength?: number): number {
  if (maxValueLength == null) return DEFAULT_AUDIT_MAX_VALUE_LENGTH
  if (!Number.isFinite(maxValueLength)) return DEFAULT_AUDIT_MAX_VALUE_LENGTH
  return Math.max(1, Math.trunc(maxValueLength))
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value
  if (maxLength <= 1) return '…'.slice(0, maxLength)
  return `${value.slice(0, maxLength - 1)}…`
}

function stableStringify(value: unknown, seen: WeakSet<object>): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value)
  }
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'function' || typeof value === 'symbol') return null
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    return `[binary:${value.length}]`
  }
  if (value instanceof Uint8Array) {
    return `[binary:${value.byteLength}]`
  }
  if (typeof value === 'object') {
    if (seen.has(value as object)) return '[Circular]'
    seen.add(value as object)
    try {
      if (Array.isArray(value)) {
        const items = value.map(item => {
          const text = stableStringify(item, seen)
          return text == null ? 'null' : text
        })
        return `[${items.join(',')}]`
      }
      const record = value as Record<string, unknown>
      const keys = Object.keys(record).sort()
      const pairs: string[] = []
      for (const key of keys) {
        const text = stableStringify(record[key], seen)
        if (text !== undefined) pairs.push(`${JSON.stringify(key)}:${JSON.stringify(text)}`)
      }
      return `{${pairs.join(',')}}`
    } finally {
      seen.delete(value as object)
    }
  }
  return String(value)
}

function serializeRaw(value: unknown): string | null {
  try {
    const text = stableStringify(value, new WeakSet<object>())
    return text == null ? null : text
  } catch {
    try {
      return String(value)
    } catch {
      return null
    }
  }
}

/** Sérialise une valeur en texte lisible, tronqué à `maxLength` caractères. */
export function serializeAuditValue(
  value: unknown,
  maxLength: number = DEFAULT_AUDIT_MAX_VALUE_LENGTH,
): string | null {
  const raw = serializeRaw(value)
  if (raw == null) return null
  return truncate(raw, normalizeMaxLength(maxLength))
}

export function auditValueType(value: unknown): AuditLogValueType {
  if (value === null || value === undefined) return 'null'
  if (value instanceof Date) return 'date'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number' || typeof value === 'bigint') return 'number'
  if (typeof value === 'object') return 'object'
  return 'string'
}

function hasMeaningfulValue(value: unknown): boolean {
  return value !== undefined && value !== null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/**
 * Compare deux snapshots (avant/après) et retourne uniquement les champs
 * modifiés. `before` absent ⇒ création (tous les champs renseignés de `after`) ;
 * `after` absent ⇒ suppression (tous les champs renseignés de `before`).
 */
export function diffAuditValues(
  before: unknown,
  after: unknown,
  options: AuditDiffOptions = {},
): AuditValueChange[] {
  const maxLength = normalizeMaxLength(options.maxValueLength)
  const ignored = new Set(options.ignoreFields ?? [])
  const beforeRecord = asRecord(before)
  const afterRecord = asRecord(after)
  if (!beforeRecord && !afterRecord) return []

  const changes: AuditValueChange[] = []

  if (!beforeRecord && afterRecord) {
    for (const field of Object.keys(afterRecord)) {
      if (ignored.has(field)) continue
      const value = afterRecord[field]
      if (!hasMeaningfulValue(value)) continue
      changes.push({
        field,
        oldValue: null,
        newValue: serializeAuditValue(value, maxLength),
        valueType: auditValueType(value),
      })
    }
    return changes
  }

  if (beforeRecord && !afterRecord) {
    for (const field of Object.keys(beforeRecord)) {
      if (ignored.has(field)) continue
      const value = beforeRecord[field]
      if (!hasMeaningfulValue(value)) continue
      changes.push({
        field,
        oldValue: serializeAuditValue(value, maxLength),
        newValue: null,
        valueType: auditValueType(value),
      })
    }
    return changes
  }

  const beforeObj = beforeRecord!
  const afterObj = afterRecord!
  const fields = [...Object.keys(beforeObj)]
  for (const field of Object.keys(afterObj)) {
    if (!fields.includes(field)) fields.push(field)
  }

  for (const field of fields) {
    if (ignored.has(field)) continue
    const oldRaw = serializeRaw(beforeObj[field])
    const newRaw = serializeRaw(afterObj[field])
    if (oldRaw === newRaw) continue
    const oldValue = oldRaw == null ? null : truncate(oldRaw, maxLength)
    const newValue = newRaw == null ? null : truncate(newRaw, maxLength)
    const typeSource = hasMeaningfulValue(afterObj[field]) ? afterObj[field] : beforeObj[field]
    changes.push({
      field,
      oldValue,
      newValue,
      valueType: auditValueType(typeSource),
    })
  }

  return changes
}
