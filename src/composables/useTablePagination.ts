import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { clampPage, pageCount, paginate } from '@/utils/pagination'

export interface TablePaginationOptions {
  /** Taille de page initiale (10 par défaut, comme les tableaux déjà paginés). */
  pageSize?: number
  /** Tailles proposées dans le sélecteur de pagination. */
  pageSizes?: number[]
}

/**
 * Pagination client standardisée pour les tableaux (`el-table` + `el-pagination`).
 *
 * `source` peut être un `ref`, un `computed` ou un getter (par ex. une liste
 * filtrée). La page est automatiquement ramenée dans [1, totalPages] quand la
 * liste rétrécit (suppression, filtre) et réinitialisée à 1 au changement de
 * taille de page. Les filtres/recherches doivent appeler `resetPage()`.
 */
export function useTablePagination<T>(
  source: MaybeRefOrGetter<readonly T[]>,
  options: TablePaginationOptions = {},
) {
  const page = ref(1)
  const pageSize = ref(options.pageSize ?? 10)
  const pageSizes = options.pageSizes ?? [10, 20, 50]

  const total = computed(() => toValue(source).length)
  const totalPages = computed(() => pageCount(total.value, pageSize.value))
  const paginated = computed(() => paginate(toValue(source), page.value, pageSize.value))

  function clamp(): number {
    const next = clampPage(page.value, total.value, pageSize.value)
    if (next !== page.value) page.value = next
    return next
  }

  function resetPage(): void {
    page.value = 1
  }

  watch(total, clamp, { immediate: true })
  watch(pageSize, () => {
    page.value = 1
  })

  return {
    page,
    pageSize,
    pageSizes,
    total,
    totalPages,
    paginated,
    clamp,
    resetPage,
  }
}
