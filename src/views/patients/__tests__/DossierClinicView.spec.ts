// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, computed, ref } from 'vue'
import DossierClinicView from '../DossierClinicView.vue'

// ===========================================================================
// Hoisted mocks
// ===========================================================================
const {
  mockFetchDocumentTypes,
  mockFetchDocumentsByPatient,
  mockCreateDocument,
  mockDeleteDocument,
  mockListEncountersByPatient,
  mockElMessage,
  mockElMessageBox,
  mockSelectDocument,
  mockOpenPdf,
  mockSignDocument,
  mockIpcInvoke,
  state,
} = vi.hoisted(() => ({
  mockFetchDocumentTypes: vi.fn(),
  mockFetchDocumentsByPatient: vi.fn(),
  mockCreateDocument: vi.fn(),
  mockDeleteDocument: vi.fn(),
  mockListEncountersByPatient: vi.fn(),
  mockElMessage: { success: vi.fn(), warning: vi.fn(), info: vi.fn(), error: vi.fn() },
  mockElMessageBox: { confirm: vi.fn(() => Promise.resolve()), alert: vi.fn(() => Promise.resolve()), prompt: vi.fn(() => Promise.resolve({ value: 'secret' })) },
  mockSelectDocument: vi.fn(),
  mockOpenPdf: vi.fn(),
  mockSignDocument: vi.fn(),
  mockIpcInvoke: vi.fn(),
  state: {
    documents: [] as any[],
    selectedDocument: null as any,
    loading: false,
    documentTypes: [] as any[],
  },
}))

// ===========================================================================
// Module mocks
// ===========================================================================
vi.mock('vue-router', () => ({
  useRoute: vi.fn(() => ({ params: { id: '1' } })),
}))

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

vi.mock('element-plus', () => ({
  ElMessage: mockElMessage,
  ElMessageBox: mockElMessageBox,
}))

vi.mock('@element-plus/icons-vue', () => ({
  Plus: { render: () => {} },
  Delete: { render: () => {} },
  Upload: { render: () => {} },
  User: { render: () => {} },
  View: { render: () => {} },
  ArrowLeft: { render: () => {} },
  DocumentChecked: { render: () => {} },
  Lock: { render: () => {} },
  Download: { render: () => {} },
  Printer: { render: () => {} },
  Close: { render: () => {} },
  ZoomIn: { render: () => {} },
  ZoomOut: { render: () => {} },
}))

vi.mock('@/composables/usePatientContext', async () => {
  const { ref } = await import('vue')
  const activePatient = ref({
    id: 1,
    nom: 'Doe',
    prenom: 'John',
    civilite: 'M',
    nip: 'NIP-001',
    site_id: 1,
  })
  const age = ref(45)
  return {
    usePatientContext: vi.fn(() => ({ activePatient, age })),
  }
})

vi.mock('@/composables/useClinicalDocuments', async () => {
  const { ref: vueRef } = await import('vue')
  const docsRef = vueRef<any[]>([])
  const docTypesRef = vueRef<any[]>([])
  const loadingRef = vueRef(false)

  return {
    useClinicalDocuments: vi.fn(() => {
      const selectedDocument = vueRef(state.selectedDocument)
      // Sync refs with state on each call (called per mount)
      docsRef.value = [...state.documents]
      docTypesRef.value = [...state.documentTypes]
      loadingRef.value = state.loading

      return {
        documentTypes: docTypesRef,
        documents: docsRef,
        selectedDocument,
        loading: loadingRef,
        fetchDocumentTypes: mockFetchDocumentTypes,
        fetchDocumentsByPatient: mockFetchDocumentsByPatient,
        createDocument: mockCreateDocument,
        importFile: vi.fn(),
        openPdf: mockOpenPdf,
        updateDocumentData: vi.fn(),
        signDocument: mockSignDocument,
        deleteDocument: mockDeleteDocument,
        getDocumentType: (typeId: string) => state.documentTypes.find((t: any) => t.id === typeId) ?? null,
        selectDocument: (doc: any) => { selectedDocument.value = doc; mockSelectDocument(doc) },
      }
    }),
  }
})

vi.mock('@/composables/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: { value: { id: 1, prenom: 'Test', nom: 'User', role: 'MEDECIN' } },
  })),
}))

vi.mock('@/composables/useCurrencies', () => ({
  useCurrencies: vi.fn(() => ({
    formatCurrency: vi.fn((amount: number) => `${amount} GNF`),
  })),
}))

vi.mock('@/composables/useEncounters', () => ({
  useEncounters: vi.fn(() => ({
    listEncountersByPatient: mockListEncountersByPatient,
  })),
}))

vi.mock('@/composables/useUsers', () => ({
  useUsers: vi.fn(() => ({
    users: { value: [{ id: 1, nom: 'Doe', prenom: 'John', specialties: [] }, { id: 2, nom: 'Smith', prenom: 'Anna', specialties: [] }] },
    loadUsers: vi.fn(() => Promise.resolve()),
  })),
  getUserDisplayName: vi.fn((u: any) => `${u.prenom || ''} ${(u.nom || '').toUpperCase()}`.trim() || String(u.id ?? '')),
}))

// ===========================================================================
// Helpers
// ===========================================================================
function waitForData() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

// ===========================================================================
// Stubs
// ===========================================================================
const stubs = {
  'el-table': {
    name: 'ElTableStub',
    components: {
      RowSlotProvider: {
        name: 'RowSlotProvider',
        props: ['row'],
        provide() { return { tableRow: computed(() => this.row) } },
        template: '<slot />',
      },
    },
    template: [
      '<div class="el-table">',
      '  <div v-for="(item, idx) in (data || [])" :key="item.id ?? idx" class="el-table__row" @click="$emit(\'row-click\', item)">',
      '    <RowSlotProvider :row="item"><slot /></RowSlotProvider>',
      '  </div>',
      '</div>',
    ].join(''),
    props: ['data', 'highlightCurrentRow', 'size', 'emptyText'],
    emits: ['row-click'],
  },
  'el-table-column': {
    name: 'ElTableColumnStub',
    inject: ['tableRow'],
    template: '<div class="el-table-column" :data-label="label"><slot :row="tableRow" /></div>',
    props: ['label', 'prop', 'width', 'minWidth', 'align', 'fixed', 'type'],
  },
  'el-button': {
    template:
      '<button class="el-button" :disabled="disabled" :title="title || \'\'" @click="$emit(\'click\', $event)"><slot /></button>',
    props: ['disabled', 'type', 'size', 'icon', 'text', 'loading', 'title'],
    emits: ['click'],
  },
  'el-tag': {
    template: '<span class="el-tag" :class="`el-tag--${type}`"><slot /></span>',
    props: ['type', 'size', 'effect'],
  },
  'el-empty': {
    template: '<div class="el-empty"><p class="el-empty__description">{{ description }}</p><slot /></div>',
    props: ['description', 'imageSize'],
  },
  'el-dialog': {
    template: [
      '<div v-if="modelValue" class="el-dialog">',
      '  <div class="el-dialog__header">{{ title }}<slot name="header" /></div>',
      '  <div class="el-dialog__body"><slot /></div>',
      '  <div v-if="$slots.footer" class="el-dialog__footer"><slot name="footer" /></div>',
      '</div>',
    ].join(''),
    props: ['modelValue', 'title', 'width', 'top'],
    emits: ['update:modelValue'],
  },
  'el-select': {
    template: [
      '<select class="el-select" :value="modelValue" @change="onChange">',
      '  <slot />',
      '</select>',
    ].join(''),
    props: ['modelValue', 'filterable', 'placeholder', 'style'],
    emits: ['update:modelValue', 'change'],
    methods: {
      onChange(e: Event) {
        const val = (e.target as HTMLSelectElement).value
        this.$emit('update:modelValue', val)
        this.$emit('change', val)
      },
    },
  },
  'el-option': {
    template: '<option class="el-option" :value="value">{{ label }}</option>',
    props: ['value', 'label'],
  },
  'el-skeleton': {
    template: '<div class="el-skeleton"><slot /></div>',
    props: ['rows', 'animated'],
  },
  'el-tooltip': {
    template: '<div class="el-tooltip"><slot /></div>',
    props: ['content', 'placement', 'showAfter'],
  },
  'el-icon': {
    template: '<span class="el-icon"><slot /></span>',
  },
  'el-alert': {
    template: '<div class="el-alert" :class="`el-alert--${type}`">{{ title }}<slot /></div>',
    props: ['type', 'title', 'closable', 'showIcon'],
  },
  'el-form': {
    template: '<form class="el-form"><slot /></form>',
    props: ['model', 'rules', 'labelPosition'],
    methods: {
      validate() { return Promise.resolve(true) },
      clearValidate() {},
      resetFields() {},
    },
  },
  'el-form-item': {
    template: '<div class="el-form-item"><label>{{ label }}</label><slot /></div>',
    props: ['label', 'prop'],
  },
  'el-popconfirm': {
    template: '<div class="el-popconfirm"><slot /></div>',
    props: ['title'],
  },
  'el-segmented': {
    template: `
      <div class="el-segmented">
        <button
          v-for="opt in options"
          :key="opt.value"
          class="el-segmented__item"
          :class="{ 'is-active': modelValue === opt.value }"
          @click="$emit('update:modelValue', opt.value)"
        >{{ opt.label }}</button>
      </div>
    `,
    props: ['modelValue', 'options', 'size'],
    emits: ['update:modelValue'],
  },
  'el-date-picker': {
    template: '<div class="el-date-picker" :value="modelValue" />',
    props: ['modelValue', 'type', 'rangeSeparator', 'startLabel', 'endLabel', 'startPlaceholder', 'endPlaceholder', 'valueFormat', 'size', 'style'],
    emits: ['update:modelValue'],
  },
  'el-tabs': {
    name: 'ElTabsStub',
    template: '<div class="el-tabs"><slot /></div>',
    props: ['modelValue'],
    provide() { return { activeFamilyTab: computed(() => this.modelValue) } },
  },
  'el-tab-pane': {
    name: 'ElTabPaneStub',
    template: '<div class="el-tab-pane" v-if="name === activeFamilyTab"><slot /></div>',
    props: ['label', 'name'],
    inject: { activeFamilyTab: { default: () => ref('') } },
  },
  ImportDocumentDialog: {
    template: '<div class="import-document-dialog-stub" v-if="visible"><slot /></div>',
    props: ['visible', 'documentTypes', 'disabled'],
    emits: ['update:visible', 'import'],
  },
  ClinicalDocForm: {
    name: 'ClinicalDocForm',
    template: '<div class="clinical-doc-form"><slot /></div>',
    props: ['document', 'documentType', 'readonly', 'contactDisplay', 'hideHeader'],
    emits: ['save', 'sign', 'close'],
  },
}

// ===========================================================================
// Factory helpers
// ===========================================================================
function makeDocumentType(overrides: Record<string, any> = {}) {
  return {
    id: 'dt-consult',
    code: 'CONSULT',
    label: 'Compte rendu de consultation',
    category: 'Consultation',
    formSchema: [],
    acteLabel: null,
    acteIdDeclenche: null,
    prixUnitaire: null,
    ...overrides,
  }
}

function makeDocument(overrides: Record<string, any> = {}) {
  return {
    id: 'doc-1',
    contactId: '42',
    documentTypeId: 'dt-consult',
    title: null,
    status: 'draft',
    formData: {},
    signedAt: null,
    signedBy: null,
    createdBy: '1',
    createdAt: '2026-07-03T10:00:00.000Z',
    updatedAt: '2026-07-03T10:00:00.000Z',
    documentType: makeDocumentType(),
    ...overrides,
  }
}

function makeEncounter(overrides: Record<string, any> = {}) {
  return {
    id: 42,
    patient_id: 1,
    contact_type: 'hospitalisation',
    contact_type_precision: null,
    start_date: '2026-07-01T08:00:00.000Z',
    end_date: '2026-07-01T09:00:00.000Z',
    service_id: 5,
    service_name: 'Médecine générale',
    status: 'active',
    origin: 'direct',
    zone_situation: 'ambulatoire',
    prise_en_charge: 'classique',
    ...overrides,
  }
}

// ===========================================================================
// Tests
// ===========================================================================
describe('DossierClinicView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.documents = []
    state.loading = false
    state.selectedDocument = null
    state.documentTypes = []

    mockFetchDocumentTypes.mockResolvedValue(undefined)
    mockFetchDocumentsByPatient.mockResolvedValue(undefined)
    mockListEncountersByPatient.mockResolvedValue([])
    mockDeleteDocument.mockResolvedValue(true)
    mockSignDocument.mockResolvedValue(true)
    mockCreateDocument.mockResolvedValue(makeDocument())
    mockSelectDocument.mockImplementation((doc: any) => { state.selectedDocument = doc })
    mockIpcInvoke.mockImplementation(async (channel: string) => {
      if (channel === 'localites:list') return []
      if (channel === 'sites:list') return [{ id: 1, name: 'Site principal' }]
      return null
    })
  })

  // -----------------------------------------------------------------------
  // Document list — empty state & data loading
  // -----------------------------------------------------------------------
  describe('document list', () => {
    it('shows empty state when no documents exist', async () => {
      state.documents = []
      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(wrapper.find('.el-table').exists()).toBe(true)
    })

    it('loads and displays documents on mount', async () => {
      const docs = [
        makeDocument({ id: 'doc-1', documentType: makeDocumentType({ label: 'Compte rendu' }) }),
        makeDocument({ id: 'doc-2', documentType: makeDocumentType({ label: 'Ordonnance', category: 'consultation' }) }),
      ]
      state.documents = docs

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(mockFetchDocumentsByPatient).toHaveBeenCalledTimes(1)
      expect(mockFetchDocumentsByPatient).toHaveBeenCalledWith(1)
      expect(wrapper.find('.el-table').exists()).toBe(true)
      expect(wrapper.text()).toContain('Compte rendu')
      expect(wrapper.text()).toContain('Ordonnance')
    })

    it('calls fetchDocumentTypes and listEncountersByPatient on mount', async () => {
      state.documents = [makeDocument()]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(mockFetchDocumentTypes).toHaveBeenCalledTimes(1)
      expect(mockFetchDocumentsByPatient).toHaveBeenCalledWith(1)
      expect(mockListEncountersByPatient).toHaveBeenCalledWith(1, 'active')
    })

    it('renders loading skeleton during initial load', async () => {
      mockFetchDocumentTypes.mockReturnValue(new Promise(() => {}))
      state.documents = []

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()

      expect(wrapper.find('.el-skeleton').exists()).toBe(true)
    })
  })

  // -----------------------------------------------------------------------
  // "Nouveau Document" button opens the type dialog
  // -----------------------------------------------------------------------
  describe('"Nouveau Document" button', () => {
    it('opens the type selection dialog when clicked', async () => {
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(wrapper.find('.el-dialog').exists()).toBe(false)

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      expect(newBtn).toBeTruthy()
      await newBtn!.trigger('click')
      await nextTick()

      expect(wrapper.find('.el-dialog').exists()).toBe(true)
      expect(wrapper.find('.el-dialog').isVisible()).toBe(true)
    })
  })

  // -----------------------------------------------------------------------
  // Dialog — type selection
  // -----------------------------------------------------------------------
  describe('type selection dialog', () => {
    it('shows document type dropdown when activeContact exists', async () => {
      const encounters = [makeEncounter({ id: 42 })]
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue(encounters)

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      await newBtn!.trigger('click')
      await nextTick()

      const dialog = wrapper.find('.el-dialog')
      expect(dialog.exists()).toBe(true)
      expect(dialog.text()).toContain('Type de document')
    })

    it('shows empty message when no active contact', async () => {
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue([])

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      await newBtn!.trigger('click')
      await nextTick()

      const dialog = wrapper.find('.el-dialog')
      expect(dialog.text()).toContain('Aucun contact actif')
    })
  })

  // -----------------------------------------------------------------------
  // Creating a document
  // -----------------------------------------------------------------------
  describe('creating a document', () => {
    it('calls createDocument when type is selected and Créer clicked', async () => {
      const docTypes = [makeDocumentType({ id: 'dt-1', label: 'Compte rendu' })]
      const encounters = [makeEncounter({ id: 42, service_id: 5 })]

      state.documents = []
      state.documentTypes = docTypes
      mockFetchDocumentTypes.mockImplementation(async () => {
        state.documents = []
      })
      mockListEncountersByPatient.mockResolvedValue(encounters)
      mockCreateDocument.mockResolvedValue(makeDocument())

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      await newBtn!.trigger('click')
      await nextTick()

      // Find the select inside the dialog (not the filter bar select)
      const dialogSelect = wrapper.find('.el-dialog .el-select')
      expect(dialogSelect.exists()).toBe(true)
      await dialogSelect.setValue('dt-1')
      await nextTick()

      const createBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Créer')
      expect(createBtn).toBeTruthy()
      await createBtn!.trigger('click')

      await waitForData()
      await nextTick()

      expect(mockCreateDocument).toHaveBeenCalledTimes(1)
      expect(mockElMessage.success).toHaveBeenCalledWith(
        expect.stringContaining('Document créé'),
      )
    })

    it('disables Créer button when no type is selected', async () => {
      const encounters = [makeEncounter({ id: 42 })]
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue(encounters)

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      await newBtn!.trigger('click')
      await nextTick()

      const createBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Créer')
      expect(createBtn!.attributes('disabled')).toBeDefined()
    })
  })

  // -----------------------------------------------------------------------
  // Row click — opens full page form
  // -----------------------------------------------------------------------
  describe('row click — full page form', () => {
    it('enters full page mode when a table row is clicked', async () => {
      const docs = [
        makeDocument({
          id: 'doc-1',
          documentType: makeDocumentType({ label: 'Compte rendu' }),
          contactId: '42',
          status: 'draft',
        }),
      ]
      state.documents = docs

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const row = wrapper.find('.el-table__row')
      expect(row.exists()).toBe(true)
      await row.trigger('click')
      await nextTick()

      expect(mockSelectDocument).toHaveBeenCalled()
      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)
    })

    it('displays document title in full page header', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'draft',
      })
      state.documents = [doc]
      state.selectedDocument = doc

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.fullPageMode = true
      await nextTick()

      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)
      expect(wrapper.find('.dossier-clinic__full-page-doc-title').text()).toContain('Compte rendu')
    })

    it('shows signed status tag in full page header', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        status: 'signed',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
      })
      state.documents = [doc]
      state.selectedDocument = doc

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.fullPageMode = true
      await nextTick()

      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)
      expect(wrapper.find('.dossier-clinic__full-page-header-right').text()).toContain('Signé')
    })

    it('returns to list when back button is clicked', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
      })
      state.documents = [doc]
      state.selectedDocument = doc

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.fullPageMode = true
      await nextTick()

      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)

      const backBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Retour'))
      expect(backBtn).toBeTruthy()
      await backBtn!.trigger('click')
      await nextTick()

      expect(mockSelectDocument).toHaveBeenCalledWith(null)
    })
  })

  // -----------------------------------------------------------------------
  // Delete with confirmation
  // -----------------------------------------------------------------------
  describe('delete with confirmation', () => {
    it('calls deleteDocument after confirmation', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'draft',
      })
      state.documents = [doc]
      mockDeleteDocument.mockResolvedValue(true)

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.onDelete(doc)

      await waitForData()
      await nextTick()

      expect(mockElMessageBox.prompt).toHaveBeenCalledWith(
        expect.stringContaining('supprimer'),
        'Confirmation par mot de passe',
        expect.objectContaining({ inputType: 'password' }),
      )
      expect(mockIpcInvoke).toHaveBeenCalledWith('auth:verify-password', { userId: 1, password: 'secret' })
      expect(mockDeleteDocument).toHaveBeenCalledWith('doc-1')
      expect(mockFetchDocumentsByPatient).toHaveBeenCalled()
    })

    it('does not delete when password prompt is cancelled', async () => {
      mockElMessageBox.prompt.mockRejectedValueOnce('cancel')

      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'draft',
      })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.onDelete(doc)

      await waitForData()
      await nextTick()

      expect(mockDeleteDocument).not.toHaveBeenCalled()
    })
  })

  // -----------------------------------------------------------------------
  // Sign / re-sign from the list (écrasement total de la signature)
  // -----------------------------------------------------------------------
  describe('sign / re-sign from the list', () => {
    it('asks for confirmation and signs a draft document', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'draft',
        source: 'created',
      })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleSignRow(doc)

      expect(mockElMessageBox.prompt).toHaveBeenCalledWith(
        expect.stringContaining('signer'),
        'Confirmation par mot de passe',
        expect.objectContaining({ inputType: 'password' }),
      )
      expect(mockIpcInvoke).toHaveBeenCalledWith('auth:verify-password', { userId: 1, password: 'secret' })
      expect(mockSignDocument).toHaveBeenCalledWith('doc-1', '1')
      expect(mockFetchDocumentsByPatient).toHaveBeenCalled()
    })

    it('does not re-sign a signed document (signing is for drafts only)', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'signed',
        signedAt: '2026-07-03T10:00:00.000Z',
        signedBy: '1',
        source: 'created',
      })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleSignRow(doc)

      expect(mockElMessageBox.confirm).not.toHaveBeenCalled()
      expect(mockSignDocument).not.toHaveBeenCalled()
    })

    it('does not sign when password prompt is cancelled', async () => {
      mockElMessageBox.prompt.mockRejectedValueOnce('cancel')

      const doc = makeDocument({
        id: 'doc-1',
        documentType: makeDocumentType({ label: 'Compte rendu' }),
        status: 'draft',
        source: 'created',
      })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleSignRow(doc)

      expect(mockSignDocument).not.toHaveBeenCalled()
    })

    it('skips signing for imported documents', async () => {
      const doc = makeDocument({
        id: 'doc-1',
        status: 'draft',
        source: 'imported',
      })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleSignRow(doc)

      expect(mockElMessageBox.confirm).not.toHaveBeenCalled()
      expect(mockSignDocument).not.toHaveBeenCalled()
    })
  })

  // -----------------------------------------------------------------------
  // PDF row (expand) & PDF ouverture
  // -----------------------------------------------------------------------
  describe('PDF row & ouverture', () => {
    it('opens the stored PDF when the document has a pdfPath', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleOpenPdf(doc)

      expect(mockOpenPdf).toHaveBeenCalledWith('/tmp/doc.pdf')
    })

    it('does nothing when the document has no pdfPath', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: null })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.vm.handleOpenPdf(doc)

      expect(mockOpenPdf).not.toHaveBeenCalled()
    })

    it('row-click on the expand column does not open the document full page', async () => {
      const doc = makeDocument({ id: 'doc-1' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.onRowClick(doc, { type: 'expand' })

      expect(mockSelectDocument).not.toHaveBeenCalled()
      expect(wrapper.vm.fullPageMode).toBe(false)
    })

    it('row-click on a data column opens the document full page', async () => {
      const doc = makeDocument({ id: 'doc-1' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.onRowClick(doc, { type: 'default', prop: 'title' })

      expect(mockSelectDocument).toHaveBeenCalledWith(doc)
      expect(wrapper.vm.fullPageMode).toBe(true)
    })

    it('row-click on a document with a pdfPath goes to the full page (l\'aperçu in-app est réservé au bouton explicite)', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.find('.el-table__row').trigger('click')
      await nextTick()

      expect(mockSelectDocument).toHaveBeenCalledWith(doc)
      expect(wrapper.vm.fullPageMode).toBe(true)
      expect(wrapper.vm.previewDoc).toBeNull()
    })

    it('the explicit "Aperçu" button stages the in-app preview dialog without entering full page', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      await wrapper.find('.el-table__row').trigger('click')
      await nextTick()
      // retour à la liste pour repartir d'un état neutre
      wrapper.vm.handleBackToList()
      await nextTick()

      const callsBeforeClick = mockSelectDocument.mock.calls.length
      const apercuBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Ouvrir dans l\'app'))
      expect(apercuBtn).toBeTruthy()
      await apercuBtn!.trigger('click')
      await nextTick()

      // le bouton ne déclenche ni selectDocument ni le plein écran
      expect(mockSelectDocument.mock.calls.length).toBe(callsBeforeClick)
      expect(wrapper.vm.fullPageMode).toBe(false)
      // la ligne est stagée pour le HtmlPreviewDialog (channel clinical-documents:preview)
      expect(wrapper.vm.previewDoc).toEqual(doc)
    })

    it('row-click on a document without a pdfPath keeps the full page behavior', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: null })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      wrapper.vm.onRowClick(doc, { type: 'default', prop: 'title' })

      expect(mockSelectDocument).toHaveBeenCalledWith(doc)
      expect(wrapper.vm.fullPageMode).toBe(true)
      expect(wrapper.vm.previewDoc).toBeNull()
    })
  })

  // -----------------------------------------------------------------------
  // Compact expand row — PDF/DOC download buttons (WS4)
  // -----------------------------------------------------------------------
  describe('compact expand row (pdf actions)', () => {
    it('renders "Télécharger PDF" and "Télécharger DOC" for documents with a pdfPath', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(wrapper.text()).toContain('Télécharger PDF')
      expect(wrapper.text()).toContain('Télécharger DOC')
    })

    it('shows an empty state instead of pdf buttons when the document has no pdfPath', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: null })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(wrapper.text()).toContain('Aucun PDF disponible pour ce document.')
      expect(wrapper.text()).not.toContain('Télécharger PDF')
    })

    it('invokes clinical-documents:export-pdf when "Télécharger PDF" is clicked', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const pdfBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Télécharger PDF'))
      expect(pdfBtn).toBeTruthy()
      await pdfBtn!.trigger('click')

      expect(mockIpcInvoke).toHaveBeenCalledWith('clinical-documents:export-pdf', { docId: 'doc-1' })
    })

    it('invokes clinical-documents:export-doc when "Télécharger DOC" is clicked', async () => {
      const doc = makeDocument({ id: 'doc-1', pdfPath: '/tmp/doc.pdf' })
      state.documents = [doc]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const docBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Télécharger DOC'))
      expect(docBtn).toBeTruthy()
      await docBtn!.trigger('click')

      expect(mockIpcInvoke).toHaveBeenCalledWith('clinical-documents:export-doc', { docId: 'doc-1' })
    })
  })

  // -----------------------------------------------------------------------
  // Patient identity is rendered once, by the PatientLayout banner
  // -----------------------------------------------------------------------
  describe('patient identity', () => {
    it('does not duplicate the patient header card inside the tab', async () => {
      state.documents = []

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      expect(wrapper.find('.dossier-clinic__patient-card').exists()).toBe(false)
      expect(wrapper.find('.dossier-clinic-view__toolbar').exists()).toBe(true)
    })
  })

  // -----------------------------------------------------------------------
  // "Site" column
  // -----------------------------------------------------------------------
  describe('"Site" column', () => {
    it('renders row.siteName in the Site column', async () => {
      state.documents = [
        makeDocument({ id: 'doc-1', siteName: 'Site principal', documentType: makeDocumentType({ label: 'Compte rendu' }) }),
        makeDocument({ id: 'doc-2', siteName: null, documentType: makeDocumentType({ label: 'Ordonnance' }) }),
      ]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const siteCells = wrapper.findAll('.el-table-column[data-label="Site"]')
      expect(siteCells).toHaveLength(2)
      expect(siteCells[0].text()).toContain('Site principal')
      expect(siteCells[1].text()).toContain('—')
    })
  })

  // -----------------------------------------------------------------------
  // "Créé le" column — date + time
  // -----------------------------------------------------------------------
  describe('"Créé le" column', () => {
    it('renders the creation date with time', async () => {
      state.documents = [
        makeDocument({ id: 'doc-1', createdAt: '2026-07-03T10:00:00.000Z' }),
      ]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const createdCell = wrapper.find('.el-table-column[data-label="Créé le"]')
      expect(createdCell.exists()).toBe(true)
      // date + time (HH:MM) — timezone independent regex
      expect(createdCell.text()).toMatch(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)
    })
  })

  // -----------------------------------------------------------------------
  // "Créateur" column
  // -----------------------------------------------------------------------
  describe('"Créateur" column', () => {
    it('renders creator name in the Créateur column (mapped via useUsers) and falls back to raw id', async () => {
      state.documents = [
        makeDocument({ id: 'doc-1', createdBy: '1', documentType: makeDocumentType({ label: 'Compte rendu' }) }),
        makeDocument({ id: 'doc-2', createdBy: '999', documentType: makeDocumentType({ label: 'Ordonnance' }) }),
      ]

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const creatorCells = wrapper.findAll('.el-table-column[data-label="Créateur"]')
      expect(creatorCells).toHaveLength(2)
      expect(creatorCells[0].text()).toContain('John')
      expect(creatorCells[1].text()).toContain('999')
    })
  })

  // -----------------------------------------------------------------------
  // Dialog close resets state
  // -----------------------------------------------------------------------
  describe('dialog close resets state', () => {
    it('resets selectedTypeId when dialog is closed', async () => {
      const encounters = [makeEncounter({ id: 42 })]
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue(encounters)

      const wrapper = mount(DossierClinicView, { global: { stubs } })

      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      await newBtn!.trigger('click')
      await nextTick()

      expect(wrapper.find('.el-dialog').exists()).toBe(true)

      wrapper.vm.showTypeDialog = false
      await nextTick()

      expect(wrapper.vm.selectedTypeId).toBe('')
      expect(wrapper.find('.el-dialog').exists()).toBe(false)
    })
  })

  // -----------------------------------------------------------------------
  // Import document dialog
  // -----------------------------------------------------------------------
  describe('import document dialog', () => {
    it('renders "Importer Document" button (not "Importer PDF")', async () => {
      state.documents = []
      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      const importBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Importer Document'))
      expect(importBtn).toBeTruthy()
      // Ensure it's not "Importer PDF"
      const pdfBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Importer PDF'))
      expect(pdfBtn).toBeUndefined()
    })

    it('opens import dialog when "Importer Document" button is clicked', async () => {
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])
      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      const importBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Importer Document'))
      expect(importBtn).toBeTruthy()
      await importBtn!.trigger('click')
      await nextTick()

      // The ImportDocumentDialog stub should be visible
      const dialog = wrapper.find('.import-document-dialog-stub')
      expect(dialog.exists()).toBe(true)
    })

    it('disables import button when no active contact', async () => {
      state.documents = []
      mockListEncountersByPatient.mockResolvedValue([])
      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      const importBtn = wrapper.findAll('button.el-button').find(b => b.text().includes('Importer Document'))
      expect(importBtn!.attributes('disabled')).toBeDefined()
    })
  })

  // -----------------------------------------------------------------------
  // Source filter
  // -----------------------------------------------------------------------
  describe('source filter', () => {
    it('filters documents by source: "created" shows only non-imported', async () => {
      state.documentTypes = [
        makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' }),
      ]
      state.documents = [
        makeDocument({ id: 'doc-1', source: 'created', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-2', source: 'imported', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-3', source: 'created', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
      ]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      // Default shows all 3
      const rows = wrapper.findAll('.el-table__row')
      expect(rows).toHaveLength(3)

      // Click "Créés" segmented item
      const createdBtn = wrapper.findAll('.el-segmented__item').find(b => b.text() === 'Créés')
      expect(createdBtn).toBeTruthy()
      await createdBtn!.trigger('click')
      await nextTick()

      const rowsAfter = wrapper.findAll('.el-table__row')
      expect(rowsAfter).toHaveLength(2)
    })

    it('filters documents by source: "imported" shows only imported', async () => {
      state.documentTypes = [
        makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' }),
      ]
      state.documents = [
        makeDocument({ id: 'doc-1', source: 'created', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-2', source: 'imported', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
      ]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      const importedBtn = wrapper.findAll('.el-segmented__item').find(b => b.text() === 'Importés')
      await importedBtn!.trigger('click')
      await nextTick()

      const rows = wrapper.findAll('.el-table__row')
      expect(rows).toHaveLength(1)
    })
  })

  // -----------------------------------------------------------------------
  // Document type filter
  // -----------------------------------------------------------------------
  describe('document type filter', () => {
    it('filters documents by document type', async () => {
      state.documentTypes = [
        makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' }),
        makeDocumentType({ id: 'dt-2', label: 'Labo', category: 'consultation' }),
      ]
      state.documents = [
        makeDocument({ id: 'doc-1', documentTypeId: 'dt-1', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-2', documentTypeId: 'dt-2', documentType: makeDocumentType({ id: 'dt-2', category: 'consultation' }) }),
        makeDocument({ id: 'doc-3', documentTypeId: 'dt-1', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
      ]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      // Default: all 3
      expect(wrapper.findAll('.el-table__row')).toHaveLength(3)

      // Set type filter via VM
      const vm = wrapper.vm as any
      vm.filterTypeId = 'dt-2'
      await nextTick()

      expect(wrapper.findAll('.el-table__row')).toHaveLength(1)

      // Clear filter
      vm.filterTypeId = null
      await nextTick()
      expect(wrapper.findAll('.el-table__row')).toHaveLength(3)
    })
  })

  // -----------------------------------------------------------------------
  // Date range filter
  // -----------------------------------------------------------------------
  describe('date range filter', () => {
    it('filters documents by date range', async () => {
      state.documentTypes = [
        makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' }),
      ]
      state.documents = [
        makeDocument({ id: 'doc-1', createdAt: '2026-07-03T10:00:00.000Z', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-2', createdAt: '2026-08-15T10:00:00.000Z', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-3', createdAt: '2026-09-01T10:00:00.000Z', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
      ]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      // Default: all 3
      expect(wrapper.findAll('.el-table__row')).toHaveLength(3)

      // Filter to July only
      const vm = wrapper.vm as any
      vm.filterDateRange = ['2026-07-01', '2026-07-31']
      await nextTick()

      expect(wrapper.findAll('.el-table__row')).toHaveLength(1)

      // Clear filter
      vm.filterDateRange = null
      await nextTick()
      expect(wrapper.findAll('.el-table__row')).toHaveLength(3)
    })
  })

  // -----------------------------------------------------------------------
  // Combined filters
  // -----------------------------------------------------------------------
  describe('combined filters', () => {
    it('combines source + type + date filters together', async () => {
      state.documentTypes = [
        makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' }),
        makeDocumentType({ id: 'dt-2', label: 'Labo', category: 'consultation' }),
      ]
      state.documents = [
        makeDocument({ id: 'doc-1', source: 'created', createdAt: '2026-07-03T10:00:00.000Z', documentTypeId: 'dt-1', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-2', source: 'imported', createdAt: '2026-07-10T10:00:00.000Z', documentTypeId: 'dt-2', documentType: makeDocumentType({ id: 'dt-2', category: 'consultation' }) }),
        makeDocument({ id: 'doc-3', source: 'created', createdAt: '2026-08-01T10:00:00.000Z', documentTypeId: 'dt-1', documentType: makeDocumentType({ id: 'dt-1', category: 'consultation' }) }),
        makeDocument({ id: 'doc-4', source: 'created', createdAt: '2026-07-05T10:00:00.000Z', documentTypeId: 'dt-2', documentType: makeDocumentType({ id: 'dt-2', category: 'consultation' }) }),
      ]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      // Default: all 4
      expect(wrapper.findAll('.el-table__row')).toHaveLength(4)

      const vm = wrapper.vm as any

      // Filter: source=created, type=dt-1, date=July
      const createdBtn = wrapper.findAll('.el-segmented__item').find(b => b.text() === 'Créés')
      await createdBtn!.trigger('click')
      vm.filterTypeId = 'dt-1'
      vm.filterDateRange = ['2026-07-01', '2026-07-31']
      await nextTick()

      // Only doc-1 matches: created + dt-1 + July
      expect(wrapper.findAll('.el-table__row')).toHaveLength(1)
    })
  })

  // -----------------------------------------------------------------------
  // Row click renders ClinicalDocForm
  // -----------------------------------------------------------------------
  describe('row click renders ClinicalDocForm', () => {
    it('renders ClinicalDocForm in full page mode with correct props', async () => {
      const docType = makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' })
      const doc = makeDocument({
        id: 'doc-1',
        documentTypeId: 'dt-1',
        documentType: docType,
        contactId: '42',
        status: 'draft',
      })
      state.documents = [doc]
      state.documentTypes = [docType]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      // Click the row
      const row = wrapper.find('.el-table__row')
      expect(row.exists()).toBe(true)
      await row.trigger('click')
      await nextTick()

      // Full page should show
      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)

      // ClinicalDocForm stub should be rendered
      const form = wrapper.findComponent({ name: 'ClinicalDocForm' })
      expect(form.exists()).toBe(true)
      expect(form.props('document')).toEqual(doc)
      expect(form.props('readonly')).toBe(false)
    })
  })

  // -----------------------------------------------------------------------
  // Full-page header — "Retour à la liste" + "Fermer" (Feature: hideHeader)
  // -----------------------------------------------------------------------
  describe('full-page header (Retour à la liste + Fermer)', () => {
    function mountAndEnterFullPage() {
      const docType = makeDocumentType({ id: 'dt-1', label: 'Compte rendu', category: 'consultation' })
      const doc = makeDocument({
        id: 'doc-1',
        documentTypeId: 'dt-1',
        documentType: docType,
        contactId: '42',
        status: 'draft',
      })
      state.documents = [doc]
      state.documentTypes = [docType]
      mockListEncountersByPatient.mockResolvedValue([makeEncounter()])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      return wrapper.vm.$nextTick().then(() => waitForData()).then(() => nextTick()).then(async () => {
        await wrapper.find('.el-table__row').trigger('click')
        await nextTick()
        return wrapper
      })
    }

    it('renders BOTH the "Retour à la liste" and the "Fermer" button in the full-page header', async () => {
      const wrapper = await mountAndEnterFullPage()
      expect(wrapper.find('.dossier-clinic__full-page').exists()).toBe(true)
      const retour = wrapper.findAll('button.el-button').find(b => b.text().includes('Retour'))
      const fermer = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Fermer')
      expect(retour).toBeTruthy()
      expect(fermer).toBeTruthy()
    })

    it('passes hide-header to ClinicalDocForm as true', async () => {
      const wrapper = await mountAndEnterFullPage()
      const form = wrapper.findComponent({ name: 'ClinicalDocForm' })
      expect(form.exists()).toBe(true)
      expect(form.props('hideHeader')).toBe(true)
    })

    it('"Fermer" button calls handleBackToList (returns to list)', async () => {
      const wrapper = await mountAndEnterFullPage()
      const fermer = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Fermer')
      expect(fermer).toBeTruthy()
      await fermer!.trigger('click')
      await nextTick()
      expect(mockSelectDocument).toHaveBeenCalledWith(null)
    })
  })

  // -----------------------------------------------------------------------
  // Auto resolution CS/Hospi — "Nouveau Document" type dialog
  // -----------------------------------------------------------------------
  describe('auto resolution of document type from active encounter', () => {
    const catalog = () => [
      makeDocumentType({
        id: 'dt-crc-cardio',
        code: 'CRC_CARDIO',
        label: 'CRC Cardio',
        category: 'Consultation',
        contactTypes: ['consultation'],
        serviceIds: [1],
        isActive: true,
      }),
      makeDocumentType({
        id: 'dt-crc-endo',
        code: 'CRC_ENDO',
        label: 'CRC Endo',
        category: 'Consultation',
        contactTypes: ['consultation'],
        serviceIds: [2],
        isActive: true,
      }),
      makeDocumentType({
        id: 'dt-crh-endo',
        code: 'CRH_ENDO',
        label: 'CRH Endo',
        category: 'Hospitalisation',
        contactTypes: ['hospitalisation'],
        serviceIds: [2],
        isActive: true,
      }),
    ]

    async function mountAndOpenDialog(encounter: ReturnType<typeof makeEncounter>, types = catalog()) {
      state.documents = []
      state.documentTypes = types
      mockListEncountersByPatient.mockResolvedValue([encounter])

      const wrapper = mount(DossierClinicView, { global: { stubs } })
      await nextTick()
      await waitForData()
      await nextTick()

      const newBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Nouveau Document')
      expect(newBtn).toBeTruthy()
      await newBtn!.trigger('click')
      await nextTick()
      return wrapper
    }

    it('preselects CRC_CARDIO for a cardiology consultation', async () => {
      const wrapper = await mountAndOpenDialog(
        makeEncounter({ contact_type: 'consultation', service_id: 1 }),
      )

      expect(wrapper.vm.selectedTypeId).toBe('dt-crc-cardio')
      const select = wrapper.find('.el-dialog .el-select')
      expect((select.element as HTMLSelectElement).value).toBe('dt-crc-cardio')
    })

    it('preselects CRH_ENDO for an endocrinology hospitalisation', async () => {
      const wrapper = await mountAndOpenDialog(
        makeEncounter({ contact_type: 'hospitalisation', service_id: 2 }),
      )

      expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')
    })

    it('preserves the user override when another type is selected', async () => {
      const wrapper = await mountAndOpenDialog(
        makeEncounter({ contact_type: 'consultation', service_id: 1 }),
      )
      expect(wrapper.vm.selectedTypeId).toBe('dt-crc-cardio')

      const select = wrapper.find('.el-dialog .el-select')
      await select.setValue('dt-crc-endo')
      await nextTick()
      expect(wrapper.vm.selectedTypeId).toBe('dt-crc-endo')

      // Updating the active encounter while the dialog is open must not clobber the user's choice.
      wrapper.vm.activeContact = makeEncounter({ contact_type: 'consultation', service_id: 1, id: 77 })
      await nextTick()
      expect(wrapper.vm.selectedTypeId).toBe('dt-crc-endo')
    })

    it('does not preselect when the encounter service is unknown (manual choice preserved)', async () => {
      const wrapper = await mountAndOpenDialog(
        makeEncounter({ contact_type: 'consultation', service_id: 999 }),
      )

      expect(wrapper.vm.selectedTypeId).toBe('')
      const createBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Créer')
      expect(createBtn!.attributes('disabled')).toBeDefined()
    })

    it('re-resolves on reopen after the dialog close reset', async () => {
      const wrapper = await mountAndOpenDialog(
        makeEncounter({ contact_type: 'hospitalisation', service_id: 2 }),
      )
      expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')

      wrapper.vm.showTypeDialog = false
      await nextTick()
      expect(wrapper.vm.selectedTypeId).toBe('')

      wrapper.vm.showTypeDialog = true
      await nextTick()
      expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')
    })
  })


})
