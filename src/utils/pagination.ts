/**
 * Helpers de pagination client partagés par les tableaux de l'application.
 *
 * Les listes paginées doivent rester cohérentes quand un filtre réduit la
 * liste, après une suppression ou quand la taille de page change : la page
 * courante est toujours ramenée dans [1, nombre de pages].
 */
export function pageCount(total: number, pageSize: number): number {
  const size = Math.max(1, Math.trunc(Number(pageSize) || 1))
  const safeTotal = Math.max(0, Math.trunc(Number(total) || 0))
  return Math.max(1, Math.ceil(safeTotal / size))
}

export function clampPage(page: number, total: number, pageSize: number): number {
  const current = Math.trunc(Number(page) || 1)
  return Math.min(Math.max(1, current), pageCount(total, pageSize))
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.trunc(Number(pageSize) || 1))
  const safePage = clampPage(page, items.length, size)
  const start = (safePage - 1) * size
  return items.slice(start, start + size)
}
