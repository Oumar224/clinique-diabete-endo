import { describe, it, expect } from 'vitest'
import {
  collectProtocoleDoseColumns,
  propagateProtocoleGrid,
  snapshotProtocoleGrid,
  isProtocoleInsulineCode,
} from '../protocole-insuline-calc'

const FIELDS = [
  { key: 'facteurPonderation', type: 'number' },
  ...Array.from({ length: 7 }, (_, row) => [0, 1, 2].map(col => ({ key: 'dose_' + row + '_' + col, type: 'number' }))).flat(),
  { key: 'dose_7_0', type: 'static' },
]
const COLUMNS = collectProtocoleDoseColumns(FIELDS)

describe('protocole-insuline-calc', () => {
  it('regroupe les champs de dose numériques par colonne (repas), en ignorant les statiques', () => {
    expect(COLUMNS[0]).toEqual(['dose_0_0', 'dose_1_0', 'dose_2_0', 'dose_3_0', 'dose_4_0', 'dose_5_0', 'dose_6_0'])
    expect(COLUMNS[2][0]).toBe('dose_0_2')
    expect(Object.keys(COLUMNS)).toEqual(['0', '1', '2'])
  })

  it('propage valeur précédente + facteur de pondération par colonne (ex. 10 + 0,01 → 10,01 → 10,02…)', () => {
    const data: Record<string, any> = {}
    const previous = snapshotProtocoleGrid(data, COLUMNS)
    data.facteurPonderation = 0.01
    data.dose_0_0 = 10
    data.dose_0_1 = 4
    data.dose_0_2 = 6

    propagateProtocoleGrid(data, COLUMNS, previous)

    expect(data.dose_1_0).toBe(10.01)
    expect(data.dose_2_0).toBe(10.02)
    expect(data.dose_6_0).toBe(10.06)
    expect(data.dose_1_1).toBe(4.01)
    expect(data.dose_1_2).toBe(6.01)
    expect(data.dose_6_2).toBe(6.06)
  })

  it('propage à partir de la cellule modifiée vers le bas', () => {
    const data: Record<string, any> = {
      facteurPonderation: 0.1,
      dose_0_0: 2, dose_1_0: 2.1, dose_2_0: 2.2, dose_3_0: 2.3,
      dose_4_0: 2.4, dose_5_0: 2.5, dose_6_0: 2.6,
    }
    const previous = snapshotProtocoleGrid(data, COLUMNS)
    data.dose_2_0 = 5

    propagateProtocoleGrid(data, COLUMNS, previous)

    expect(data.dose_1_0).toBe(2.1)
    expect(data.dose_3_0).toBe(5.1)
    expect(data.dose_4_0).toBe(5.2)
    expect(data.dose_6_0).toBe(5.4)
  })

  it('ne fait rien sans facteur de pondération ou sans changement', () => {
    const data: Record<string, any> = { dose_0_0: 10 }
    const previous = snapshotProtocoleGrid(data, COLUMNS)
    expect(propagateProtocoleGrid(data, COLUMNS, previous)).toEqual([])
    data.dose_0_0 = 11
    propagateProtocoleGrid(data, COLUMNS, previous)
    expect(data.dose_1_0).toBeUndefined()
  })

  it('reconnaît les codes protocoles insuline', () => {
    expect(isProtocoleInsulineCode('protocole-insuline-lente')).toBe(true)
    expect(isProtocoleInsulineCode('protocole-insuline-semi-lente')).toBe(true)
    expect(isProtocoleInsulineCode('ORDONNANCE_LIBRE')).toBe(false)
  })
})

