// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

let callbacks: {
  available?: (info: any) => void
  downloaded?: (info: any) => void
  progress?: (p: any) => void
  error?: (e: any) => void
}
const mockInstall = vi.fn()
const mockDownload = vi.fn()
const mockCheck = vi.fn()
const cleanups: Array<ReturnType<typeof vi.fn>> = []

;(window as any).electronAPI = {
  autoUpdater: {
    checkForUpdates: (...args: any[]) => mockCheck(...args),
    installUpdate: (...args: any[]) => mockInstall(...args),
    downloadUpdate: (...args: any[]) => mockDownload(...args),
    onUpdateAvailable: (cb: any) => {
      callbacks.available = cb
      const cleanup = vi.fn(); cleanups.push(cleanup); return cleanup
    },
    onUpdateDownloaded: (cb: any) => {
      callbacks.downloaded = cb
      const cleanup = vi.fn(); cleanups.push(cleanup); return cleanup
    },
    onDownloadProgress: (cb: any) => {
      callbacks.progress = cb
      const cleanup = vi.fn(); cleanups.push(cleanup); return cleanup
    },
    onError: (cb: any) => {
      callbacks.error = cb
      const cleanup = vi.fn(); cleanups.push(cleanup); return cleanup
    },
  },
}

import UpdateNotifier from '../update-notifier.vue'

const STUBS = {
  'el-button': {
    props: ['type', 'loading', 'disabled'],
    emits: ['click'],
    template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  'el-progress': {
    props: ['percentage', 'strokeWidth', 'showText', 'color'],
    template: '<div class="el-progress" :data-percent="percentage" />',
  },
}

function mountNotifier() {
  return mount(UpdateNotifier, { global: { stubs: STUBS } })
}

describe('UpdateNotifier (carte de mise à jour)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    callbacks = {}
    cleanups.length = 0
    // Empêche la simulation de progression en mode dev de créer des timers ouverts
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('souscrit aux événements et affiche la carte avec la nouvelle icône', async () => {
    const wrapper = mountNotifier()
    expect(mockCheck).toHaveBeenCalled()
    expect(wrapper.find('.update-card').exists()).toBe(false)

    callbacks.available?.({ version: '2.0.0' })
    await flushPromises()
    expect(wrapper.find('.update-card').exists()).toBe(true)
    expect(wrapper.find('.update-card__eyebrow').text()).toBe("Mise à jour de l'application")
    expect(wrapper.find('.update-card__title').text()).toBe('Téléchargement en cours...')
    expect(wrapper.text()).toContain('2.0.0')
    expect(wrapper.find('.el-progress').attributes('data-percent')).toBe('0')

    callbacks.progress?.({ percent: 42, bytesPerSecond: 1, total: 100, transferred: 42 })
    await flushPromises()
    expect(wrapper.find('.el-progress').attributes('data-percent')).toBe('42')
  })

  it('passe en état prêt, redémarre et ferme la carte', async () => {
    const wrapper = mountNotifier()
    callbacks.available?.({ version: '2.0.0' })
    await flushPromises()
    callbacks.downloaded?.({ version: '2.0.0' })
    await flushPromises()

    expect(wrapper.find('.update-card').classes()).toContain('update-card--success')
    expect(wrapper.find('.update-card__title').text()).toBe('Mise à jour prête à être installée')

    const later = wrapper.findAll('button').find(b => b.text().includes('Plus tard'))
    expect(later).toBeDefined()
    await later!.trigger('click')
    expect(wrapper.find('.update-card').exists()).toBe(false)

    // Réouverture puis redémarrage
    callbacks.available?.({ version: '2.0.0' })
    await flushPromises()
    callbacks.downloaded?.({ version: '2.0.0' })
    await flushPromises()
    const restart = wrapper.findAll('button').find(b => b.text().includes('Redémarrer maintenant'))
    expect(restart).toBeDefined()
    mockInstall.mockResolvedValue(undefined)
    await restart!.trigger('click')
    expect(mockInstall).toHaveBeenCalled()
  })

  it('affiche l’erreur et la classe erreur si l’installation échoue', async () => {
    const wrapper = mountNotifier()
    callbacks.available?.({ version: '2.0.0' })
    await flushPromises()
    callbacks.downloaded?.({ version: '2.0.0' })
    await flushPromises()
    mockInstall.mockRejectedValueOnce(new Error('Accès refusé'))
    const restart = wrapper.findAll('button').find(b => b.text().includes('Redémarrer maintenant'))
    await restart!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.update-card').classes()).toContain('update-card--error')
    expect(wrapper.find('.update-card__error').text()).toContain('Accès refusé')
  })

  it('nettoie les listeners au démontage', () => {
    const wrapper = mountNotifier()
    wrapper.unmount()
    expect(cleanups).toHaveLength(4)
    expect(cleanups.every(cb => cb.mock.calls.length === 1)).toBe(true)
  })
})
