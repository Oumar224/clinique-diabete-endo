import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockError = vi.hoisted(() => vi.fn())

vi.mock('element-plus', () => ({
  ElMessage: { error: mockError },
}))

import { showCapturedErrorOnce, resetCapturedErrorToastCache } from '../ui-error'

describe('showCapturedErrorOnce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockError.mockClear()
    resetCapturedErrorToastCache()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('n’affiche qu’une fois la même erreur dans la fenêtre de dédoublonnage', () => {
    showCapturedErrorOnce(new Error('boom'))
    showCapturedErrorOnce(new Error('boom'))
    expect(mockError).toHaveBeenCalledTimes(1)
    expect(mockError).toHaveBeenCalledWith('Erreur: boom')
    vi.advanceTimersByTime(2000)
    showCapturedErrorOnce(new Error('boom'))
    expect(mockError).toHaveBeenCalledTimes(2)
  })

  it('affiche les erreurs différentes', () => {
    showCapturedErrorOnce(new Error('a'))
    showCapturedErrorOnce(new Error('b'))
    expect(mockError).toHaveBeenCalledTimes(2)
  })
})
