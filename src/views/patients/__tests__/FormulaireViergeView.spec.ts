// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick, h, cloneVNode } from 'vue'
import FormulaireViergeView from '../FormulaireViergeView.vue'

const mocks = vi.hoisted(() => ({
  fetchTemplates: vi.fn(),
  fetchAllTemplates: vi.fn(),
  fetchByPatient: vi.fn(),
  createBlankForm: vi.fn(),
  updateFormData: vi.fn(),
  signBlankForm: vi.fn(),
  deleteBlankForm: vi.fn(),
  downloadPdf: vi.fn(),
  selectDocument: vi.fn(),
  releaseSaving: vi.fn(),
  state: {
    templates: [] as any[],
    documents: [] as any[],
    selectedDocument: null as any,
    loading: false,
  },
}))

vi.mock('vue-router', () => ({ useRoute: vi.fn(() => ({ name: 'patient-formulaire-vierge', params: { id: '7' } })) }))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({ activePatient: { value: { id: 7, nom: 'Doe', prenom: 'John' } } }),
}))

vi.mock('@/composables/useBlankForms', () => ({
  useBlankForms: () => ({
    templates: { value: mocks.state.templates },
    documents: { value: mocks.state.documents },
    selectedDocument: { value: mocks.state.selectedDocument },
    loading: { value: mocks.state.loading },
    fetchTemplates: mocks.fetchTemplates,
    fetchAllTemplates: mocks.fetchAllTemplates,
    fetchByPatient: mocks.fetchByPatient,
    createBlankForm: mocks.createBlankForm,
    updateFormData: mocks.updateFormData,
    signBlankForm: mocks.signBlankForm,
    deleteBlankForm: mocks.deleteBlankForm,
    downloadPdf: mocks.downloadPdf,
    getTemplate: (id: string) => mocks.state.templates.find((t) => t.id === id),
    selectDocument: (doc: any) => { mocks.state.selectedDocument = doc; mocks.selectDocument(doc) },
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn(() => Promise.resolve()) },
}))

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
            (slots.default ? slots.default({ row }) : []).map((vnode: any) =>
              // Give each column its own row explicitly instead of relying on
              // shared mutable state (which made every column show the last row).
              cloneVNode(vnode, { row }),
            ),
          ),
        ))
      }
    },
  },
  'el-table-column': {
    template: '<div class="el-table-column" :data-label="label"><slot :row="row" /></div>',
    props: ['label', 'row'],
  },
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type', 'icon', 'text'], emits: ['click'] },
  'el-select': { template: '<select class="el-select" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>', props: ['modelValue', 'placeholder', 'clearable'], emits: ['update:modelValue'] },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-input': { template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'placeholder'], emits: ['update:modelValue'] },
  'el-tag': { template: '<span class="el-tag"><slot /></span>', props: ['type', 'size', 'effect'] },
  'el-tooltip': { template: '<div class="el-tooltip"><slot /></div>', props: ['content'] },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
  'el-skeleton': { template: '<div class="el-skeleton" />', props: ['rows', 'animated'] },
  'TemplatePickerDialog': { name: 'TemplatePickerDialog', template: '<div class="picker-stub" v-if="visible" />', props: ['visible', 'templates'], emits: ['update:visible', 'select'] },
  'BlankFormForm': { name: 'BlankFormForm', template: '<div class="form-stub" />', props: ['document', 'template', 'readonly'], emits: ['save', 'sign', 'close', 'preview', 'download'], methods: { releaseSaving: mocks.releaseSaving } },
  'HtmlPreviewDialog': { name: 'HtmlPreviewDialog', template: '<div class="preview-stub" />', props: ['title', 'channel', 'downloadChannel', 'params', 'orientation'], emits: ['close'], methods: { open() {} } },
}

function makeDoc(overrides: Record<string, any> = {}) {
  return {
    id: 'doc-1', patientId: '7', templateId: 'tpl-1',
    templateLabel: 'Lettre de demande d’avis', templateCode: 'lettre-demande-avis',
    formData: {}, status: 'draft', signedAt: null,
    createdAt: '2026-11-28T08:00:00.000Z', updatedAt: '2026-11-28T08:00:00.000Z',
    ...overrides,
  }
}

function makeTemplate() {
  return {
    id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
    category: 'lettre' as const, active: true, formSchema: { sections: [] },
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  }
}

describe('FormulaireViergeView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.templates = [makeTemplate()]
    mocks.state.documents = []
    mocks.state.selectedDocument = null
    mocks.fetchTemplates.mockResolvedValue(undefined)
    mocks.fetchAllTemplates.mockResolvedValue(undefined)
    mocks.fetchByPatient.mockResolvedValue(undefined)
    mocks.createBlankForm.mockResolvedValue(makeDoc())
    mocks.updateFormData.mockResolvedValue(true)
    mocks.signBlankForm.mockResolvedValue(true)
    mocks.deleteBlankForm.mockResolvedValue(true)
  })

  it('loads templates and documents for the active patient on mount', async () => {
    mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(mocks.fetchTemplates).toHaveBeenCalledTimes(1)
    expect(mocks.fetchAllTemplates).toHaveBeenCalledTimes(1)
    expect(mocks.fetchByPatient).toHaveBeenCalledWith(7)
  })

  it('shows the empty state and the "Nouveau formulaire" toolbar button', async () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(wrapper.text()).toContain('Aucun formulaire pour ce patient')
    expect(wrapper.findAll('button.el-button').some((b) => b.text() === 'Nouveau formulaire')).toBe(true)
  })

  it('hides Signer and disables Supprimer for signed documents', async () => {
    mocks.state.documents = [makeDoc({ status: 'signed' })]
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(wrapper.text()).toContain('Signé')
    expect(wrapper.findAll('button.el-button').some((b) => b.text() === 'Signer / verrouiller')).toBe(false)
    const deleteBtn = wrapper.findAll('button.el-button').find((b) => b.text() === 'Supprimer')!
    expect(deleteBtn.attributes('disabled')).toBeDefined()
  })

  it('filters documents by status', async () => {
    mocks.state.documents = [makeDoc(), makeDoc({ id: 'doc-2', status: 'signed' })]
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    wrapper.vm.filterStatus = 'signed'
    await nextTick()
    expect(wrapper.vm.filteredDocuments).toHaveLength(1)
    expect(wrapper.vm.filteredDocuments[0].id).toBe('doc-2')
  })

  it('opens the picker and creates a draft from the selected template code', async () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    const newBtn = wrapper.findAll('button.el-button').find((b) => b.text() === 'Nouveau formulaire')!
    await newBtn.trigger('click')
    const picker = wrapper.findComponent({ name: 'TemplatePickerDialog' })
    picker.vm.$emit('select', 'lettre-demande-avis')
    await nextTick()
    await nextTick()
    await nextTick()
    expect(mocks.createBlankForm).toHaveBeenCalledWith(7, 'tpl-1', {})
    expect(wrapper.vm.fullPageMode).toBe(true)
  })

  it('stages the preview dialog with the blank-forms channels', () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    const vm = wrapper.vm as any
    vm.openPreview(makeDoc())
    expect(vm.previewDoc.id).toBe('doc-1')
    expect(vm.previewChannels.channel).toBe('blank-forms:preview')
    expect(vm.previewChannels.downloadChannel).toBe('blank-forms:export-pdf')
  })

  it('releases the form saving lock when saving the draft fails', async () => {
    const doc = makeDoc()
    mocks.state.selectedDocument = doc
    mocks.updateFormData.mockResolvedValue(false)
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    ;(wrapper.vm as any).openDocument(doc)
    await nextTick()
    const form = wrapper.findComponent({ name: 'BlankFormForm' })
    expect(form.exists()).toBe(true)
    form.vm.$emit('save', { nom: 'Doe' })
    await nextTick()
    await nextTick()
    await nextTick()
    expect(mocks.updateFormData).toHaveBeenCalledWith('doc-1', { nom: 'Doe' })
    expect(mocks.releaseSaving).toHaveBeenCalledTimes(1)
  })

  it('releases the form saving lock when signing fails', async () => {
    const doc = makeDoc()
    mocks.state.selectedDocument = doc
    mocks.signBlankForm.mockResolvedValue(false)
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    ;(wrapper.vm as any).openDocument(doc)
    await nextTick()
    const form = wrapper.findComponent({ name: 'BlankFormForm' })
    expect(form.exists()).toBe(true)
    form.vm.$emit('sign', { nom: 'Doe' })
    await flushPromises()
    expect(mocks.signBlankForm).toHaveBeenCalledWith('doc-1')
    expect(mocks.releaseSaving).toHaveBeenCalledTimes(1)
  })

  it('saves the form data before signing and passes both correct arguments', async () => {
    const doc = makeDoc()
    mocks.state.selectedDocument = doc
    const order: string[] = []
    mocks.updateFormData.mockImplementation(async () => { order.push('update'); return true })
    mocks.signBlankForm.mockImplementation(async () => { order.push('sign'); return true })
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    ;(wrapper.vm as any).openDocument(doc)
    await nextTick()
    const form = wrapper.findComponent({ name: 'BlankFormForm' })
    expect(form.exists()).toBe(true)
    form.vm.$emit('sign', { nom: 'Doe', motifs: 'Avis' })
    await nextTick()
    await nextTick()
    await nextTick()
    await nextTick()
    expect(mocks.updateFormData).toHaveBeenCalledWith('doc-1', { nom: 'Doe', motifs: 'Avis' })
    expect(mocks.signBlankForm).toHaveBeenCalledWith('doc-1')
    expect(order).toEqual(['update', 'sign'])
    expect(mocks.updateFormData.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.signBlankForm.mock.invocationCallOrder[0],
    )
  })

  it('does not sign and releases the saving lock when the pre-sign save fails', async () => {
    const doc = makeDoc()
    mocks.state.selectedDocument = doc
    mocks.updateFormData.mockResolvedValue(false)
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    ;(wrapper.vm as any).openDocument(doc)
    await nextTick()
    const form = wrapper.findComponent({ name: 'BlankFormForm' })
    expect(form.exists()).toBe(true)
    form.vm.$emit('sign', { nom: 'Doe' })
    await nextTick()
    await nextTick()
    await nextTick()
    expect(mocks.updateFormData).toHaveBeenCalledWith('doc-1', { nom: 'Doe' })
    expect(mocks.signBlankForm).not.toHaveBeenCalled()
    expect(mocks.releaseSaving).toHaveBeenCalledTimes(1)
  })
})
