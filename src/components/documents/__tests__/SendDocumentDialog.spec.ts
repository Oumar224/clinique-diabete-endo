// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockIpcInvoke = vi.hoisted(() => vi.fn())
const mockElMessage = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({ ElMessage: mockElMessage, ElMessageBox: { confirm: vi.fn() } }))

import SendDocumentDialog from '../SendDocumentDialog.vue'

const STUBS = {
  'el-dialog': {
    props: ['modelValue', 'title'],
    emits: ['update:modelValue'],
    template: '<div v-if="modelValue" class="el-dialog"><slot /></div>',
  },
  'el-button': {
    props: ['type', 'loading'],
    emits: ['click'],
    template: '<button class="el-button" @click="$emit(\'click\', $event)"><slot /></button>',
  },
}

function mountDialog() {
  return mount(SendDocumentDialog, {
    props: {
      modelValue: true,
      documentId: 'doc-1',
      documentTitle: 'Ordonnance Libre',
      defaultRecipient: 'patient@example.com',
    },
    global: { stubs: STUBS },
  })
}

describe('SendDocumentDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'document-deliveries:list') return Promise.resolve([])
      if (channel === 'document-deliveries:send') return Promise.resolve({ id: 'd1', status: 'sent' })
      return Promise.resolve(null)
    })
  })

  it('préremplit le destinataire et envoie par e-mail', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    expect((wrapper.find('[data-test="recipient"]').element as HTMLInputElement).value).toBe('patient@example.com')

    await wrapper.find('[data-test="subject"]').setValue('Votre ordonnance')
    await wrapper.find('[data-test="message"]').setValue('Bonjour')
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()

    expect(mockIpcInvoke).toHaveBeenCalledWith('document-deliveries:send', {
      documentId: 'doc-1',
      channel: 'email',
      recipient: 'patient@example.com',
      subject: 'Votre ordonnance',
      message: 'Bonjour',
    })
    expect(wrapper.emitted('sent')).toBeDefined()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  })

  it('affiche l’erreur si l’envoi échoue', async () => {
    mockIpcInvoke.mockImplementationOnce(() => Promise.resolve([]))
      .mockRejectedValueOnce(new Error('Configuration SMTP manquante'))
    const wrapper = mountDialog()
    await flushPromises()
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Configuration SMTP manquante')
    expect(wrapper.emitted('sent')).toBeUndefined()
  })
})
