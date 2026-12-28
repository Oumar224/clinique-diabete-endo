import { describe, it, expect } from 'vitest'
import { clampPage, pageCount, paginate } from '../pagination'

describe('pagination', () => {
  it('calcule le nombre de pages avec un minimum de 1', () => {
    expect(pageCount(0, 10)).toBe(1)
    expect(pageCount(1, 10)).toBe(1)
    expect(pageCount(10, 10)).toBe(1)
    expect(pageCount(11, 10)).toBe(2)
    expect(pageCount(21, 10)).toBe(3)
    expect(pageCount(5, 0)).toBe(5)
  })

  it('ramène la page courante dans les bornes', () => {
    expect(clampPage(0, 25, 10)).toBe(1)
    expect(clampPage(-3, 25, 10)).toBe(1)
    expect(clampPage(2, 25, 10)).toBe(2)
    expect(clampPage(9, 25, 10)).toBe(3)
    expect(clampPage(9, 0, 10)).toBe(1)
    expect(clampPage(Number.NaN, 25, 10)).toBe(1)
  })

  it('retourne la bonne tranche et borne une page hors plage', () => {
    const items = Array.from({ length: 23 }, (_, i) => i + 1)
    expect(paginate(items, 1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(paginate(items, 2, 10)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    expect(paginate(items, 3, 10)).toEqual([21, 22, 23])
    expect(paginate(items, 99, 10)).toEqual([21, 22, 23])
    expect(paginate(items, 1, 50)).toEqual(items)
    expect(paginate([], 4, 10)).toEqual([])
  })
})
