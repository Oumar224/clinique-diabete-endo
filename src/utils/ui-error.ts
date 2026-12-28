import { ElMessage } from 'element-plus'

const DEFAULT_DEDUPE_WINDOW_MS = 1500
const lastShown = new Map<string, number>()

/** Show a captured UI error once per short window (prevents toast stacking). */
export function showCapturedErrorOnce(err: unknown, windowMs = DEFAULT_DEDUPE_WINDOW_MS): void {
  const message = err instanceof Error ? err.message : String(err ?? '')
  const text = `Erreur: ${message}`
  const now = Date.now()
  const previous = lastShown.get(text)
  if (previous != null && now - previous < windowMs) return
  lastShown.set(text, now)
  if (lastShown.size > 100) {
    for (const [key, shownAt] of lastShown) {
      if (now - shownAt >= windowMs) lastShown.delete(key)
    }
  }
  ElMessage.error(text)
}

/** Test helper. */
export function resetCapturedErrorToastCache(): void {
  lastShown.clear()
}
