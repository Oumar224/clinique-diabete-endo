/** Définitions et normalisation du protocole unifié d'insulinothérapie. */
export const PROTOCOLE_INSULINE_CODE = 'protocole-insuline'
export const PROTOCOLE_INSULINE_CODES = [
  PROTOCOLE_INSULINE_CODE,
  'protocole-insuline-lente',
  'protocole-insuline-semi-lente',
] as const

export const PROTOCOLE_TYPE_OPTIONS = [
  { label: 'SEMI-LENTE', value: 'SEMI-LENTE' },
  { label: 'LENTE', value: 'LENTE' },
  { label: 'FEMME ENCEINTE - LENTE', value: 'FEMME ENCEINTE - LENTE' },
  { label: 'FEMME ENCEINTE - SEMI-LENTE', value: 'FEMME ENCEINTE - SEMI-LENTE' },
] as const

export type ProtocoleTypeValue = typeof PROTOCOLE_TYPE_OPTIONS[number]['value']

export const INSULINE_LENTE_TYPE_OPTIONS = [
  { label: 'Insulatard', value: 'Insulatard' },
  { label: 'Lantus', value: 'Lantus' },
  { label: 'Levemir', value: 'Levemir' },
  { label: 'Toujeo', value: 'Toujeo' },
  { label: 'Tresiba', value: 'Tresiba' },
] as const

export const PROTOCOLE_REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner'] as const
export const PROTOCOLE_NUMERIC_ROWS = 7

export const PROTOCOLE_STANDARD_RANGES = [
  '<0,80', '0,80–1,09', '1,10–1,49', '1,50–1,99',
  '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
]

/** Seuils femme enceinte (cf. src/utils/gesta-protocol.ts / PROTOCOLE_SEUILS). */
export const PROTOCOLE_GESTA_RANGES = [
  '<0,60', '0,60–0,94', '0,95–1,49', '1,50–1,99',
  '2,00–2,49', '2,50–2,99', '3,00–3,50', '>3,50',
]

export function isLenteProtocol(type: unknown): boolean {
  const value = String(type ?? '')
  return value === 'LENTE' || value === 'FEMME ENCEINTE - LENTE'
}

export function isPregnantProtocol(type: unknown): boolean {
  return String(type ?? '').startsWith('FEMME ENCEINTE')
}

/** Intervalles par défaut selon le protocole (femme enceinte vs standard). */
export function getDefaultRangesForType(type: unknown): string[] {
  return [...(isPregnantProtocol(type) ? PROTOCOLE_GESTA_RANGES : PROTOCOLE_STANDARD_RANGES)]
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function normalizeRangeLabels(raw: unknown, defaults: string[]): string[] {
  const source = Array.isArray(raw) ? raw : []
  return defaults.map((fallback, i) => {
    const value = source[i]
    return typeof value === 'string' && value.trim() !== '' ? value : fallback
  })
}

/** Normalise les données d'un document protocole (vide, v2 ou ancien LENTE/SEMI-LENTE). */
export function normalizeProtocoleInsulineData(raw: Record<string, any> | null | undefined): Record<string, any> {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
  const validTypes = new Set<string>(PROTOCOLE_TYPE_OPTIONS.map((o) => o.value))
  const typeInsuline = typeof input.typeInsuline === 'string' && validTypes.has(input.typeInsuline)
    ? input.typeInsuline
    : 'SEMI-LENTE'
  input.typeInsuline = typeInsuline
  input.typeInsulineLente = typeof input.typeInsulineLente === 'string' ? input.typeInsulineLente : ''
  const rawPeriode = String(input.periode ?? '').toLowerCase()
  input.periode = rawPeriode === 'matin' || rawPeriode === 'soir' ? rawPeriode : ''
  input.doseLente = toNumberOrNull(input.doseLente)
  input.insulatardMatin = toNumberOrNull(input.insulatardMatin)
  input.insulatardSoir = toNumberOrNull(input.insulatardSoir)
  input.facteurPonderation = toNumberOrNull(input.facteurPonderation)
  // Le champ date n'est plus saisi dans le formulaire : le PDF utilise l'horodatage courant.
  delete input.date
  for (let row = 0; row < PROTOCOLE_NUMERIC_ROWS; row++) {
    for (let col = 0; col < PROTOCOLE_REPAS.length; col++) {
      const key = 'dose_' + row + '_' + col
      input[key] = toNumberOrNull(input[key])
    }
  }
  // Compatibilité ancien protocole LENTE : une dose soir/matin devient doseLente + période.
  if (isLenteProtocol(typeInsuline) && input.doseLente === null) {
    if (input.insulatardSoir !== null) {
      input.doseLente = input.insulatardSoir
      if (!input.periode) input.periode = 'soir'
    } else if (input.insulatardMatin !== null) {
      input.doseLente = input.insulatardMatin
      if (!input.periode) input.periode = 'matin'
    }
  }
  const defaults = getDefaultRangesForType(typeInsuline)
  input.rangeLabels = normalizeRangeLabels(input.rangeLabels, defaults)
  return input
}

export function buildProtocoleCellLabel(range: string, repas: string): string {
  return range + ' — ' + repas
}
