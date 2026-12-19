// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/app', name: 'dashboard' }),
}))
vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({ user: { value: { id: 1, role: 'ADMIN' } } }),
}))

import AlertCenterButton from '../AlertCenterButton.vue'

const STUBS = {
  'el-drawer': {
    props: ['modelValue', 'title', 'size'],
    emits: ['update:modelValue'],
    template: '<div v-if="modelValue" class="el-drawer"><slot /></div>',
  },
  'el-button': {
    props: ['type', 'loading', 'disabled', 'nativeType'],
    emits: ['click'],
    template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
}

const UNREAD_ALERT = {
  id: 'a1',
  title: 'Réunion d’équipe',
  message: 'Reunion a 14h',
  severity: 'warning',
  targetRoles: ['MEDECIN'],
  targetUserIds: [],
  createdBy: 1,
  createdByName: 'Super Admin',
  createdAt: '2026-01-15T10:00:00.000Z',
  expiresAt: null,
  isActive: true,
  read: false,
  readAt: null,
}

describe('AlertCenterButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('affiche le badge non lu, ouvre le tiroir et marque comme lu', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'internal-alerts:list') return Promise.resolve([UNREAD_ALERT])
      if (channel === 'internal-alerts:mark-read') return Promise.resolve({ success: true })
      if (channel === 'internal-alerts:mark-all-read') return Promise.resolve({ success: true, updated: 1 })
      return Promise.resolve(null)
    })
    const wrapper = mount(AlertCenterButton, { global: { stubs: STUBS } })
    await flushPromises()

    expect(wrapper.find('[data-test="unread-badge"]').text()).toBe('1')
    await wrapper.find('[data-test="alert-bell"]').trigger('click')
    expect(wrapper.find('.el-drawer').exists()).toBe(true)
    expect(wrapper.text()).toContain('Réunion d’équipe')

    await wrapper.find('[data-test="mark-read"]').trigger('click')
    await flushPromises()
    expect(mockIpcInvoke).toHaveBeenCalledWith('internal-alerts:mark-read', { id: 'a1' }, { silent: true })
    expect(wrapper.find('[data-test="unread-badge"]').exists()).toBe(false)
  })

  it('permet de créer une alerte quand l’utilisateur est autorisé', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'internal-alerts:list') return Promise.resolve([])
      if (channel === 'internal-alerts:create') return Promise.resolve({ id: 'new' })
      return Promise.resolve(null)
    })
    const wrapper = mount(AlertCenterButton, { global: { stubs: STUBS } })
    await flushPromises()
    await wrapper.find('[data-test="alert-bell"]').trigger('click')
    await wrapper.find('[data-test="new-alert-toggle"]').trigger('click')

    await wrapper.find('[data-test="alert-title"]').setValue('Nouvelle alerte')
    await wrapper.find('[data-test="alert-message"]').setValue('Message important')
    await wrapper.find('[data-test="alert-submit"]').trigger('click')
    await flushPromises()

    expect(mockIpcInvoke).toHaveBeenCalledWith('internal-alerts:create', expect.objectContaining({
      title: 'Nouvelle alerte',
      message: 'Message important',
      severity: 'info',
    }))
  })

  it('marque toutes les alertes comme lues', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'internal-alerts:list') return Promise.resolve([UNREAD_ALERT, { ...UNREAD_ALERT, id: 'a2' }])
      if (channel === 'internal-alerts:mark-all-read') return Promise.resolve({ success: true, updated: 2 })
      return Promise.resolve(null)
    })
    const wrapper = mount(AlertCenterButton, { global: { stubs: STUBS } })
    await flushPromises()
    await wrapper.find('[data-test="alert-bell"]').trigger('click')
    await wrapper.find('[data-test="mark-all-read"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="unread-badge"]').exists()).toBe(false)
  })
})
