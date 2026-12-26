// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick, h, cloneVNode } from 'vue'
import DocumentsViergesView from '../DocumentsViergesView.vue'

const mocks = vi.hoisted(() => ({
  fetchTypes: vi.fn(),
  fetchDocuments: vi.fn(),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  signDocument: vi.fn(),
  deleteDocument: vi.fn(),
  downloadPdf: vi.fn(),
  selectDocument: vi.fn(),
  refs: null as any,
}))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: vi.fn() }))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn(() => Promise.resolve()) },
}))

vi.mock('@/composables/useAdministrativeDocuments', async () => {
  const { ref } = await import('vue')
  const types = ref<any[]>([])
  const documents = ref<any[]>([])
  const selectedDocument = ref<any>(null)
  const loading = ref(false)
  mocks.refs = { types, documents, selectedDocument, loading }
  return {
    useAdministrativeDocuments: () => ({
      types,
      documents,
      selectedDocument,
      loading,
      fetchTypes: mocks.fetchTypes,
      fetchDocuments: mocks.fetchDocuments,
      createDocument: mocks.createDocument,
      updateDocument: mocks.updateDocument,
      signDocument: mocks.signDocument,
      deleteDocument: mocks.deleteDocument,
      downloadPdf: mocks.downloadPdf,
      selectDocument: (doc: any) => {
        selectedDocument.value = doc
        mocks.selectDocument(doc)
      },
    }),
  }
})

const stubs = {
  'el-table': {
    props: ['data'],
    setup(props: any, { slots }: any) {
      return () => {
        const rows: any[] = props.data || []
        if (rows.length === 0) {
          return h('div', { class: 'el-table' }, slots.empty ? slots.empty({}) : [])
        }
        return h('div', { class: 'el-table' }, rows.map((row) =>
          h('div', { class: 'el-table__row' },
            (slots.default ? slots.default({ row }) : []).map((vnode: any) => cloneVNode(vnode, { row })),
          ),
        ))
      }
    },
  },
  'el-table-column': {
    template: '<div class="el-table-column"><slot :row="row" /></div>',
    props: ['label', 'row'],
  },
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type', 'icon', 'text'], emits: ['click'] },
  'el-select': { template: '<select class="el-select" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>', props: ['modelValue', 'placeholder', 'clearable', 'filterable', 'allowCreate', 'defaultFirstOption'], emits: ['update:modelValue'] },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-input': { template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'placeholder', 'clearable'], emits: ['update:modelValue'] },
  'el-tag': { template: '<span class="el-tag"><slot /></span>', props: ['type', 'size', 'effect'] },
  'el-dialog': { template: '<div v-if="modelValue" class="el-dialog">{{ title }}<slot /><slot name="footer" /></div>', props: ['modelValue', 'title', 'width'] },
  'el-form': { template: '<form><slot /></form>' },
  'el-form-item': { template: '<div class="el-form-item"><label>{{ label }}</label><slot /></div>', props: ['label'] },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
  'AdministrativeDocumentForm': { name: 'AdministrativeDocumentForm', template: '<div class="form-stub" />', props: ['document', 'types', 'readonly'], emits: ['save', 'sign', 'close', 'preview', 'download'] },
  'HtmlPreviewDialog': { name: 'HtmlPreviewDialog', template: '<div class="preview-stub" />', props: ['title', 'channel', 'downloadChannel', 'params'], emits: ['close'], methods: { open() {} } },
}

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    documentNumber: 'DV-0001',
    typeCode: 'attestation',
    typeLabel: 'Attestation',
    subject: 'Attestation de suivi',
    bodyHtml: '<p>Bonjour</p>',
    status: 'draft',
    signedAt: null,
    createdBy: 'user-1',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  }
}

function makeType() {
  return { id: 't1', code: 'attestation', label: 'Attestation', active: true, sortOrder: 1 }
}

describe('DocumentsViergesView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.refs.types.value = [makeType()]
    mocks.refs.documents.value = []
    mocks.refs.selectedDocument.value = null
    mocks.refs.loading.value = false
    mocks.fetchTypes.mockResolvedValue(undefined)
    mocks.fetchDocuments.mockResolvedValue(undefined)
    mocks.createDocument.mockResolvedValue(makeDoc())
    mocks.updateDocument.mockResolvedValue(makeDoc({ subject: 'Modifié' }))
    mocks.signDocument.mockResolvedValue(makeDoc({ status: 'signed' }))
    mocks.deleteDocument.mockResolvedValue(true)
  })

  it('renders its own title and loads types and documents on mount', async () => {
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Documents Vierges')
    expect(mocks.fetchTypes).toHaveBeenCalledTimes(1)
    expect(mocks.fetchDocuments).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Nouveau document')
    expect(wrapper.text()).toContain('Aucun document vierge pour le moment.')
  })

  it('lists documents with their number, subject and status', async () => {
    mocks.refs.documents.value = [
      makeDoc(),
      makeDoc({ id: 'doc-2', documentNumber: 'DV-0002', subject: 'Note de service', status: 'signed' }),
    ]
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()
    expect(wrapper.text()).toContain('DV-0001')
    expect(wrapper.text()).toContain('Attestation de suivi')
    expect(wrapper.text()).toContain('Note de service')
    expect(wrapper.text()).toContain('Brouillon')
    expect(wrapper.text()).toContain('Signé')
  })

  it('filters documents by status', async () => {
    mocks.refs.documents.value = [
      makeDoc(),
      makeDoc({ id: 'doc-2', documentNumber: 'DV-0002', subject: 'Note de service', status: 'signed' }),
    ]
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()
    wrapper.vm.filterStatus = 'signed'
    await nextTick()
    expect(wrapper.vm.filteredDocuments).toHaveLength(1)
    expect(wrapper.vm.filteredDocuments[0].id).toBe('doc-2')
    expect(wrapper.text()).not.toContain('Attestation de suivi')
  })

  it('creates a draft from the chosen type and opens the form', async () => {
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()

    const newButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Nouveau document')!
    await newButton.trigger('click')
    await nextTick()

    wrapper.vm.selectedTypeId = 'attestation'
    await nextTick()
    const createButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Créer')!
    await createButton.trigger('click')
    await flushPromises()

    expect(mocks.createDocument).toHaveBeenCalledWith({
      typeCode: 'attestation',
      subject: 'Attestation',
      bodyHtml: '',
    })
    expect(wrapper.vm.fullPageMode).toBe(true)
    expect(wrapper.findComponent({ name: 'AdministrativeDocumentForm' }).exists()).toBe(true)
  })

  it('shows a free-text subject input when "Autre" is chosen in the creation dialog', async () => {
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()

    const newButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Nouveau document')!
    await newButton.trigger('click')
    await nextTick()

    wrapper.vm.selectedTypeId = '__autre__'
    await nextTick()

    const dialog = wrapper.find('.el-dialog')
    expect(dialog.text()).toContain('Autre')
    const dialogInput = dialog.find('input.el-input')
    expect(dialogInput.exists()).toBe(true)

    // Le texte libre est réinitialisé quand le choix change.
    wrapper.vm.creationSubject = 'Note libre'
    await nextTick()
    wrapper.vm.selectedTypeId = 'attestation'
    await nextTick()
    expect(wrapper.vm.creationSubject).toBe('')
  })

  it('creates a document with typeCode null and the typed subject when "Autre" is chosen', async () => {
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()

    const newButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Nouveau document')!
    await newButton.trigger('click')
    await nextTick()

    wrapper.vm.selectedTypeId = '__autre__'
    await nextTick()

    const createButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Créer')!

    // Objet vide (espaces uniquement) : la création est bloquée.
    expect(createButton.attributes('disabled')).toBeDefined()
    await createButton.trigger('click')
    await flushPromises()
    expect(mocks.createDocument).not.toHaveBeenCalled()

    // Objet saisi : la création est autorisée, l'objet est trimé.
    const dialogInput = wrapper.find('.el-dialog input.el-input')
    await dialogInput.setValue('  Note manuscrite  ')
    await nextTick()
    expect(createButton.attributes('disabled')).toBeUndefined()
    await createButton.trigger('click')
    await flushPromises()

    expect(mocks.createDocument).toHaveBeenCalledTimes(1)
    expect(mocks.createDocument).toHaveBeenCalledWith({
      typeCode: null,
      subject: 'Note manuscrite',
      bodyHtml: '',
    })
    expect(wrapper.vm.fullPageMode).toBe(true)
    expect(wrapper.vm.selectedTypeId).toBeNull()
    expect(wrapper.vm.creationSubject).toBe('')
    expect(wrapper.findComponent({ name: 'AdministrativeDocumentForm' }).exists()).toBe(true)
  })

  it('forwards the form save payload with the document id', async () => {
    const doc = makeDoc()
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()
    wrapper.vm.openDocument(doc)
    await nextTick()

    const form = wrapper.findComponent({ name: 'AdministrativeDocumentForm' })
    expect(form.exists()).toBe(true)
    form.vm.$emit('save', { subject: 'Modifié', typeCode: null, bodyHtml: '<p>Autre</p>' })
    await flushPromises()

    expect(mocks.updateDocument).toHaveBeenCalledWith('doc-1', {
      subject: 'Modifié', typeCode: null, bodyHtml: '<p>Autre</p>',
    })
  })

  it('does not offer signing a signed document', async () => {
    mocks.refs.documents.value = [makeDoc({ status: 'signed' })]
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    await nextTick()

    expect(wrapper.findAll('button.el-button').some((b) => b.text() === 'Signer')).toBe(false)
    expect(mocks.signDocument).not.toHaveBeenCalled()
  })

  it('configures the preview dialog with the administrative channels', () => {
    const wrapper = mount(DocumentsViergesView, { global: { stubs, directives: { loading: {} } } })
    const preview = wrapper.findComponent({ name: 'HtmlPreviewDialog' })
    expect(preview.props('channel')).toBe('administrative-documents:preview')
    expect(preview.props('downloadChannel')).toBe('administrative-documents:export-pdf')
  })
})
