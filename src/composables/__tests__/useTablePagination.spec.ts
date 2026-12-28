import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import { useTablePagination } from '../useTablePagination'

describe('useTablePagination', () => {
  it('pagine la source par défaut par 10 et expose le total', () => {
    const items = ref(Array.from({ length: 23 }, (_, i) => i + 1))
    const { page, pageSize, total, totalPages, paginated } = useTablePagination(items)

    expect(pageSize.value).toBe(10)
    expect(total.value).toBe(23)
    expect(totalPages.value).toBe(3)
    expect(paginated.value).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])

    page.value = 3
    expect(paginated.value).toEqual([21, 22, 23])
  })

  it('accepte un getter (liste filtrée) et se réinitialise à la demande', () => {
    const all = ref(Array.from({ length: 30 }, (_, i) => i + 1))
    const filtered = () => all.value.filter(n => n % 2 === 0)
    const { page, paginated, resetPage } = useTablePagination(filtered)

    expect(paginated.value).toHaveLength(10)
    page.value = 2
    expect(paginated.value[0]).toBe(22)

    resetPage()
    expect(page.value).toBe(1)
    expect(paginated.value[0]).toBe(2)
  })

  it('clampe la page quand la source rétrécit après suppression/filtre', async () => {
    const items = ref(Array.from({ length: 25 }, (_, i) => i + 1))
    const { page, paginated } = useTablePagination(items)

    page.value = 3
    expect(paginated.value).toEqual([21, 22, 23, 24, 25])

    items.value = items.value.slice(0, 12)
    await nextTick()
    expect(page.value).toBe(2)
    expect(paginated.value).toEqual([11, 12])

    items.value = []
    await nextTick()
    expect(page.value).toBe(1)
    expect(paginated.value).toEqual([])
  })

  it('réinitialise la page à 1 quand la taille de page change', async () => {
    const items = ref(Array.from({ length: 50 }, (_, i) => i + 1))
    const { page, pageSize, paginated, totalPages } = useTablePagination(items)

    page.value = 4
    expect(paginated.value[0]).toBe(31)

    pageSize.value = 20
    await nextTick()
    expect(page.value).toBe(1)
    expect(totalPages.value).toBe(3)
    expect(paginated.value).toHaveLength(20)
  })

  it('expose clamp() pour les mises à jour manuelles', () => {
    const items = ref([1, 2, 3])
    const { page, clamp } = useTablePagination(items, { pageSize: 2 })

    page.value = 99
    expect(clamp()).toBe(2)
    expect(page.value).toBe(2)
  })
})
