/** Calcul automatique de la grille des protocoles d'insulinothérapie. */
export const PROTOCOLE_INSULINE_CODES = ['protocole-insuline', 'protocole-insuline-lente', 'protocole-insuline-semi-lente'] as const
export const FACTEUR_PONDERATION_KEY = 'facteurPonderation'
const DOSE_KEY_RE = /^dose_(\d+)_(\d+)$/

export type ProtocoleDoseColumns = Record<number, string[]>

export interface ProtocoleGridSnapshot {
  factor: number | null
  doses: Record<string, number | null>
}

export function isProtocoleInsulineCode(code: string | null | undefined): boolean {
  return !!code && (PROTOCOLE_INSULINE_CODES as readonly string[]).includes(code)
}

interface FieldLike {
  key?: unknown
  type?: unknown
}

/** Regroupe les champs de dose numériques de la grille par colonne (repas). */
export function collectProtocoleDoseColumns(fields: FieldLike[]): ProtocoleDoseColumns {
  const entries: Array<{ row: number; col: number; key: string }> = []
  for (const field of fields ?? []) {
    if (field?.type !== 'number') continue
    const key = String(field?.key ?? '')
    const match = DOSE_KEY_RE.exec(key)
    if (!match) continue
    entries.push({ row: Number(match[1]), col: Number(match[2]), key })
  }
  entries.sort((a, b) => a.col - b.col || a.row - b.row)
  const columns: ProtocoleDoseColumns = {}
  for (const entry of entries) {
    if (!columns[entry.col]) columns[entry.col] = []
    columns[entry.col].push(entry.key)
  }
  return columns
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

export function snapshotProtocoleGrid(data: Record<string, any>, columns: ProtocoleDoseColumns): ProtocoleGridSnapshot {
  const doses: Record<string, number | null> = {}
  for (const keys of Object.values(columns)) {
    for (const key of keys) doses[key] = toNumber(data?.[key])
  }
  return { factor: toNumber(data?.[FACTEUR_PONDERATION_KEY]), doses }
}

/**
 * Propage le facteur de pondération : chaque champ suivant = valeur précédente
 * + facteur (ex. premier 10 + 0,01 → 10,01 → 10,02…), colonne par colonne.
 * Retourne les clés modifiées.
 */
export function propagateProtocoleGrid(
  data: Record<string, any>,
  columns: ProtocoleDoseColumns,
  previous: ProtocoleGridSnapshot,
): string[] {
  const factor = toNumber(data?.[FACTEUR_PONDERATION_KEY])
  if (factor === null) return []
  const factorChanged = factor !== previous.factor
  const changedDoseKeys: string[] = []
  for (const keys of Object.values(columns)) {
    for (const key of keys) {
      if (toNumber(data?.[key]) !== previous.doses[key]) changedDoseKeys.push(key)
    }
  }
  if (!factorChanged && changedDoseKeys.length === 0) return []

  const starts: Record<number, number> = {}
  if (factorChanged) {
    for (const [colKey, keys] of Object.entries(columns)) {
      const firstIndex = keys.findIndex((key) => toNumber(data?.[key]) !== null)
      if (firstIndex >= 0) starts[Number(colKey)] = firstIndex
    }
  }
  for (const key of changedDoseKeys) {
    if (toNumber(data?.[key]) === null) continue
    const match = DOSE_KEY_RE.exec(key)
    if (!match) continue
    const row = Number(match[1])
    const col = Number(match[2])
    if (starts[col] === undefined || row < starts[col]) starts[col] = row
  }

  const updated: string[] = []
  for (const [colKey, startIndex] of Object.entries(starts)) {
    const keys = columns[Number(colKey)]
    if (!keys || startIndex < 0 || startIndex >= keys.length) continue
    let prevValue = toNumber(data?.[keys[startIndex]])
    if (prevValue === null) continue
    for (let index = startIndex + 1; index < keys.length; index++) {
      const nextValue = round6(prevValue + factor)
      const key = keys[index]
      if (toNumber(data?.[key]) !== nextValue) {
        data[key] = nextValue
        updated.push(key)
      }
      prevValue = nextValue
    }
  }
  return updated
}

