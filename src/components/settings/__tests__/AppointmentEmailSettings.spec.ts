// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockIpcInvoke = vi.hoisted(() => vi.fn())
const mockElMessage = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({ ElMessage: mockElMessage }))

import AppointmentEmailSettings from '../AppointmentEmailSettings.vue'

const EL_STUBS: Record<string, any> = {
  'el-form': { template: '<form><slot /></form>' },
  'el-row': { template: '<div><slot /></div>' },
  'el-col': { template: '<div><slot /></div>' },
  'el-form-item': { props: ['label'], template: '<div class="el-form-item" :data-label="label"><slot /></div>' },
  'el-input': {
    props: ['modelValue', 'type', 'placeholder'],
    emits: ['update:modelValue'],
    template: '<input :value="modelValue" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  'el-select': {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>',
  },
  'el-option': { props: ['label', 'value'], template: '<option :value="value">{{ label }}</option>' },
  'el-switch': { props: ['modelValue'], template: '<span class="switch" />' },
  'el-input-number': { props: ['modelValue'], template: '<input type="number" :value="modelValue" />' },
  'el-checkbox': { props: ['modelValue'], template: '<input type="checkbox" :checked="modelValue" />' },
  'el-button': {
    props: ['type', 'loading'],
    emits: ['click'],
    template: '<button class="el-button" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  'el-table': { props: ['data'], template: '<div class="el-table"><div v-for="row in data" :key="row.id" class="el-table-row">{{ row.subject }}</div></div>' },
  'el-table-column': { template: '<div />' },
  'el-icon': { template: '<span />' },
}

const CONFIG = {
  enabled: true,
  host: 'imap.example.com',
  port: 993,
  secure: true,
  user: 'clinique@example.com',
  password: '',
  hasPassword: true,
  folder: 'Sent',
  pollIntervalMinutes: 5,
  senderFilter: '',
  sourceMode: 'sent',
  subjectFilter: 'rendez-vous, rdv',
  markRead: false,
}

function mountSettings() {
  return mount(AppointmentEmailSettings, {
    global: { stubs: { ...EL_STUBS }, directives: { loading: {} } },
  })
}

describe('AppointmentEmailSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'appointments:email-config:get') {
        return Promise.resolve({ config: CONFIG, lastPollAt: '2026-03-01T10:00:00.000Z' })
      }
      if (channel === 'appointments:email-requests') return Promise.resolve([])
      if (channel === 'appointments:email-config:save') return Promise.resolve(CONFIG)
      if (channel === 'appointments:email-poll-now') {
        return Promise.resolve({ fetched: 1, processed: 1, created: 1, pendingConfirmation: 0, pendingPatient: 0, ignored: 0, errors: 0 })
      }
      return Promise.resolve(null)
    })
  })

  it('charge le mode « messages envoyés », le filtre d’objet et le dossier Sent', async () => {
    const wrapper = mountSettings()
    await flushPromises()
    expect(mockIpcInvoke).toHaveBeenCalledWith('appointments:email-config:get')
    const sourceSelect = wrapper.find('[data-test="source-mode"]')
    expect((sourceSelect.element as HTMLSelectElement).value).toBe('sent')
    const subjectInput = wrapper.find('[data-test="subject-filter"]')
    expect((subjectInput.element as HTMLInputElement).value).toBe('rendez-vous, rdv')
    expect(wrapper.text()).toContain('Mode « messages envoyés »')
  })

  it('enregistre la configuration avec sourceMode et subjectFilter', async () => {
    const wrapper = mountSettings()
    await flushPromises()
    await wrapper.find('[data-test="subject-filter"]').setValue('rendez-vous, contact')
    await wrapper.find('[data-test="save"]').trigger('click')
    await flushPromises()
    expect(mockIpcInvoke).toHaveBeenCalledWith('appointments:email-config:save', expect.objectContaining({
      sourceMode: 'sent',
      subjectFilter: 'rendez-vous, contact',
      folder: 'Sent',
      password: undefined,
    }))
    expect(mockElMessage.success).toHaveBeenCalled()
  })

  it('lance un relevé manuel et affiche le résumé', async () => {
    const wrapper = mountSettings()
    await flushPromises()
    await wrapper.find('[data-test="poll"]').trigger('click')
    await flushPromises()
    expect(mockIpcInvoke).toHaveBeenCalledWith('appointments:email-poll-now')
    expect(wrapper.find('.aes__result').text()).toContain('1 rendez-vous créé')
  })
})
