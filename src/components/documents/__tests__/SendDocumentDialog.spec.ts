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
      if (channel === 'document-deliveries:send') return Promise.resolve([{ id: 'd1', status: 'sent' }])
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

  it('demande la saisie manuelle quand aucun e-mail patient n’est disponible', async () => {
    const wrapper = mount(SendDocumentDialog, {
      props: {
        modelValue: true,
        documentId: 'doc-1',
        documentTitle: 'Ordonnance Libre',
        defaultRecipient: null,
      },
      global: { stubs: STUBS },
    })
    await flushPromises()
    expect((wrapper.find('[data-test="recipient"]').element as HTMLInputElement).value).toBe('')

    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()
    expect(mockIpcInvoke).not.toHaveBeenCalledWith('document-deliveries:send', expect.anything())
    expect(wrapper.text()).toContain('Saisissez l’adresse e-mail du destinataire')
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

  it('affiche une erreur visible si une adresse CC est invalide et n’envoie pas', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('[data-test="cc"]').setValue('labo@hopital')
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Adresses en copie (CC) invalides : labo@hopital')
    expect(mockIpcInvoke).not.toHaveBeenCalledWith('document-deliveries:send', expect.anything())
    expect(wrapper.emitted('sent')).toBeUndefined()
  })

  it('traite une réponse vide du service de diffusion comme une erreur', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'document-deliveries:list') return Promise.resolve([])
      if (channel === 'document-deliveries:send') return Promise.resolve(undefined)
      return Promise.resolve(null)
    })
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Le service de diffusion n’a renvoyé aucun résultat')
    expect(mockElMessage.error).toHaveBeenCalledWith(expect.stringContaining('aucun résultat'))
    expect(wrapper.emitted('sent')).toBeUndefined()
  })

  it('envoie les copies (CC) en e-mail et masque le champ CC pour WhatsApp', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    expect(wrapper.find('[data-test="cc"]').exists()).toBe(true)

    await wrapper.find('[data-test="cc"]').setValue('interne@cde.test, externe@labo.test')
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()

    expect(mockIpcInvoke).toHaveBeenCalledWith('document-deliveries:send', {
      documentId: 'doc-1',
      channel: 'email',
      recipient: 'patient@example.com',
      cc: ['interne@cde.test', 'externe@labo.test'],
      subject: 'Ordonnance Libre',
      message: undefined,
    })
    expect(mockElMessage.success).toHaveBeenCalledWith(expect.stringContaining('1 destinataire(s)'))

    await wrapper.find('[data-test="channel-whatsapp"]').setValue()
    await flushPromises()
    expect(wrapper.find('[data-test="cc"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="recipient"]').element.tagName).toBe('TEXTAREA')
    expect(wrapper.text()).toContain('Plusieurs numéros possibles')
  })

  it('envoie le même message à plusieurs numéros WhatsApp et résume le résultat', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'document-deliveries:list') return Promise.resolve([])
      if (channel === 'document-deliveries:send') {
        return Promise.resolve([{ id: 'd1', status: 'sent' }, { id: 'd2', status: 'failed' }])
      }
      return Promise.resolve(null)
    })
    const wrapper = mountDialog()
    await flushPromises()
    await wrapper.find('[data-test="channel-whatsapp"]').setValue()
    await flushPromises()

    const recipient = wrapper.find('[data-test="recipient"]')
    await recipient.setValue('+224 620 12 34 56\n+224 620 99 88 77')
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()

    expect(mockIpcInvoke).toHaveBeenCalledWith('document-deliveries:send', {
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '+224 620 12 34 56\n+224 620 99 88 77',
      subject: 'Ordonnance Libre',
      message: undefined,
    })
    expect(mockElMessage.warning).toHaveBeenCalledWith(expect.stringContaining('1 numéro(s) WhatsApp'))
    expect(mockElMessage.warning).toHaveBeenCalledWith(expect.stringContaining('1 échec(s)'))
    expect(wrapper.emitted('sent')).toBeDefined()
  })

  it('affiche un succès quand tous les numéros WhatsApp reçoivent le document', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'document-deliveries:list') return Promise.resolve([])
      if (channel === 'document-deliveries:send') {
        return Promise.resolve([{ id: 'd1', status: 'sent' }, { id: 'd2', status: 'sent' }])
      }
      return Promise.resolve(null)
    })
    const wrapper = mountDialog()
    await flushPromises()
    await wrapper.find('[data-test="channel-whatsapp"]').setValue()
    await flushPromises()
    await wrapper.find('[data-test="recipient"]').setValue('620123456, 620987654')
    await wrapper.find('[data-test="send-submit"]').trigger('click')
    await flushPromises()
    expect(mockElMessage.success).toHaveBeenCalledWith(expect.stringContaining('2 numéro(s) WhatsApp'))
  })
})
