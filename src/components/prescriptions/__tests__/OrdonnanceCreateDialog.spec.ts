// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const mockElMessage = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('element-plus', () => ({ ElMessage: mockElMessage, ElMessageBox: { confirm: vi.fn() } }))

const mockCreateDocument = vi.hoisted(() => vi.fn())
const mockUpdateDocumentData = vi.hoisted(() => vi.fn())
const mockSignDocument = vi.hoisted(() => vi.fn())
const mockFetchDocumentTypes = vi.hoisted(() => vi.fn())
const mockListEncounters = vi.hoisted(() => vi.fn())

const documentTypes = ref<any[]>([
  { id: 'type-ordo', code: 'ORDONNANCE_LIBRE', label: 'Ordonnance Libre', isActive: true, formSchema: { version: 2, tabs: [] }, category: 'prescriptions' },
  { id: 'type-lente', code: 'protocole-insuline-lente', label: 'Protocole insulinothérapie LENTE', isActive: true, formSchema: { version: 2, tabs: [] }, category: 'other' },
  { id: 'type-other', code: 'CRH_DIABETE', label: 'CRH Diabète', isActive: true, formSchema: { version: 2, tabs: [] }, category: 'hospitalization' },
])

vi.mock('@/composables/useClinicalDocuments', () => ({
  useClinicalDocuments: () => ({
    documentTypes,
    fetchDocumentTypes: mockFetchDocumentTypes,
    createDocument: mockCreateDocument,
    updateDocumentData: mockUpdateDocumentData,
    signDocument: mockSignDocument,
  }),
}))

vi.mock('@/composables/useEncounters', () => ({
  useEncounters: () => ({ listEncountersByPatient: mockListEncounters }),
}))

vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({ user: ref({ id: 7, nom: 'Doc', prenom: 'Test' }) }),
}))

vi.mock('@/components/patients/ClinicalDocForm.vue', () => ({
  default: {
    name: 'ClinicalDocForm',
    props: ['document', 'documentType', 'readonly', 'contactDisplay'],
    emits: ['save', 'sign', 'close'],
    template: '<div class="clinical-doc-form-stub" />',
  },
}))

import OrdonnanceCreateDialog from '../OrdonnanceCreateDialog.vue'

const EL_STUBS: Record<string, any> = {
  'el-dialog': {
    props: ['modelValue', 'title', 'fullscreen'],
    emits: ['update:modelValue', 'closed'],
    template: '<div class="el-dialog" v-if="modelValue"><slot /><slot name="footer" /></div>',
  },
  'el-form': { template: '<form><slot /></form>' },
  'el-form-item': { props: ['label'], template: '<div class="el-form-item" :label="label"><slot /></div>' },
  'el-select': {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>',
  },
  'el-option': { props: ['label', 'value'], template: '<option :value="value">{{ label }}</option>' },
  'el-button': {
    props: ['type', 'loading', 'disabled'],
    emits: ['click'],
    template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
}

function mountDialog(props: Record<string, any> = {}) {
  return mount(OrdonnanceCreateDialog, {
    props: { modelValue: true, patientId: 42, patientDisplay: 'John Doe', ...props },
    global: { stubs: { ...EL_STUBS } },
  })
}

describe('OrdonnanceCreateDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchDocumentTypes.mockResolvedValue(undefined)
    mockListEncounters.mockResolvedValue([{ id: 9, service_id: 3, status: 'active' }])
    mockCreateDocument.mockResolvedValue({
      id: 'doc-1', contactId: '9', documentTypeId: 'type-ordo', status: 'draft', formData: { ordonnanceSortie: [] },
    })
    mockUpdateDocumentData.mockResolvedValue(true)
    mockSignDocument.mockResolvedValue(true)
  })

  it('propose uniquement ordonnance libre et protocoles d’insuline', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    const options = wrapper.findAll('option').map(o => o.text())
    expect(options).toEqual([
      'Ordonnance Libre',
      'Protocole insulinothérapie LENTE',
    ])
  })

  it('crée le document sur le contact actif puis ouvre le formulaire dynamique', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    const createBtn = wrapper.findAll('button').find(b => b.text().includes('Créer et ouvrir'))
    await createBtn!.trigger('click')
    await flushPromises()

    expect(mockListEncounters).toHaveBeenCalledWith(42, 'active')
    expect(mockCreateDocument).toHaveBeenCalledWith('type-ordo', '9', '3', '7')
    expect(wrapper.find('.clinical-doc-form-stub').exists()).toBe(true)
  })

  it('avertit et ne crée rien sans contact actif', async () => {
    mockListEncounters.mockResolvedValue([])
    const wrapper = mountDialog()
    await flushPromises()
    const createBtn = wrapper.findAll('button').find(b => b.text().includes('Créer et ouvrir'))
    await createBtn!.trigger('click')
    await flushPromises()
    expect(mockCreateDocument).not.toHaveBeenCalled()
    expect(mockElMessage.warning).toHaveBeenCalledWith(expect.stringContaining('contact actif'))
  })

  it('enregistre puis signe le document', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    const createBtn = wrapper.findAll('button').find(b => b.text().includes('Créer et ouvrir'))
    await createBtn!.trigger('click')
    await flushPromises()

    const form = wrapper.findComponent({ name: 'ClinicalDocForm' })
    form.vm.$emit('save', { ordonnanceSortie: [{ medicament: 'Metformine' }] })
    await flushPromises()
    expect(mockUpdateDocumentData).toHaveBeenCalledWith('doc-1', { ordonnanceSortie: [{ medicament: 'Metformine' }] })

    mockUpdateDocumentData.mockClear()
    form.vm.$emit('sign')
    await flushPromises()
    expect(mockUpdateDocumentData).toHaveBeenCalledWith('doc-1', { ordonnanceSortie: [{ medicament: 'Metformine' }] })
    expect(mockSignDocument).toHaveBeenCalledWith('doc-1', '7')
    expect(wrapper.emitted('created')).toBeDefined()
  })

  it('permet de choisir un protocole d’insuline', async () => {
    const wrapper = mountDialog()
    await flushPromises()
    await wrapper.find('select').setValue('protocole-insuline-lente')
    const createBtn = wrapper.findAll('button').find(b => b.text().includes('Créer et ouvrir'))
    await createBtn!.trigger('click')
    await flushPromises()
    expect(mockCreateDocument).toHaveBeenCalledWith('type-lente', '9', '3', '7')
  })
})
