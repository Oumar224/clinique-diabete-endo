import { describe, it, expect } from 'vitest'
import {
  PROTOCOLE_TYPE_OPTIONS,
  PROTOCOLE_INSULINE_CODE,
  getDefaultRangesForType,
  isLenteProtocol,
  normalizeProtocoleInsulineData,
} from '../protocole-insuline'

describe('protocole-insuline utils', () => {
  it('expose les 4 types de protocole demandés', () => {
    expect(PROTOCOLE_INSULINE_CODE).toBe('protocole-insuline')
    expect(PROTOCOLE_TYPE_OPTIONS.map(o => o.value)).toEqual([
      'SEMI-LENTE',
      'LENTE',
      'FEMME ENCEINTE - LENTE',
      'FEMME ENCEINTE - SEMI-LENTE',
    ])
  })

  it('utilise des intervalles différents pour les protocoles femme enceinte', () => {
    expect(getDefaultRangesForType('LENTE')).toEqual([
      '<0,80', '0,80–1,09', '1,10–1,49', '1,50–1,99',
      '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
    ])
    expect(getDefaultRangesForType('FEMME ENCEINTE - LENTE')).toEqual([
      '<0,60', '0,60–0,94', '0,95–1,49', '1,50–1,99',
      '2,00–2,49', '2,50–2,99', '3,00–3,50', '>3,50',
    ])
  })

  it('distingue les protocoles lents des semi-lents', () => {
    expect(isLenteProtocol('LENTE')).toBe(true)
    expect(isLenteProtocol('FEMME ENCEINTE - LENTE')).toBe(true)
    expect(isLenteProtocol('SEMI-LENTE')).toBe(false)
    expect(isLenteProtocol('FEMME ENCEINTE - SEMI-LENTE')).toBe(false)
  })

  it('normalise un document vide avec les valeurs par défaut et sans champ date', () => {
    const data = normalizeProtocoleInsulineData({})
    expect(data.typeInsuline).toBe('SEMI-LENTE')
    expect(data.rangeLabels).toEqual(getDefaultRangesForType('SEMI-LENTE'))
    expect(data.dose_0_0).toBeNull()
    expect(data.doseLente).toBeNull()
    expect(data).not.toHaveProperty('date')
    expect(Array.isArray(data.rangeLabels)).toBe(true)
  })

  it('préserve les intervalles personnalisés et convertit un ancien protocole LENTE', () => {
    const custom = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const data = normalizeProtocoleInsulineData({
      typeInsuline: 'LENTE',
      insulatardSoir: 14,
      rangeLabels: custom,
    })
    expect(data.rangeLabels).toEqual(custom)
    expect(data.periode).toBe('soir')
    expect(data.doseLente).toBe(14)
  })
})
