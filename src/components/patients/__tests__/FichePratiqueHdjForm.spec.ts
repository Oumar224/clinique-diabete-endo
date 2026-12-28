// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

vi.mock('element-plus', () => ({
  ElMessage: { warning: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn().mockResolvedValue(true) },
}))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({ activePatient: ref({ id: 1 }) }),
}))

vi.mock('@/composables/useExport', () => ({
  useExport: () => ({ exportHdjPdf: vi.fn().mockResolvedValue(undefined) }),
}))

const mockIpcInvoke = vi.fn().mockResolvedValue([])
vi.mock('@/utils/ipc', () => ({
  ipcInvoke: (...args: unknown[]) => mockIpcInvoke(...args),
}))

import FichePratiqueHdjForm from '../FichePratiqueHdjForm.vue'

const STUBS: Record<string, any> = {
  'el-form': { template: '<form class="el-form"><slot /></form>', props: ['labelPosition', 'size'] },
  'el-form-item': { template: '<div class="el-form-item"><label>{{ label }}</label><slot /></div>', props: ['label'] },
  'el-row': { template: '<div class="el-row"><slot /></div>', props: ['gutter'] },
  'el-col': { template: '<div class="el-col"><slot /></div>', props: ['span'] },
  'el-tabs': {
    template: '<div class="el-tabs" :data-type="type"><slot /></div>',
    props: ['modelValue', 'type'],
  },
  'el-tab-pane': {
    template: '<div class="el-tab-pane" :data-name="name"><slot name="label" /><slot /></div>',
    props: ['name'],
  },
  'el-date-picker': { template: '<input class="el-date-picker" />' },
  'el-select': { template: '<select class="el-select"><slot /></select>' },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['label', 'value'] },
  'el-input': { template: '<input class="el-input" />' },
  'el-input-number': { template: '<input type="number" class="el-input-number" />' },
  'el-tag': { template: '<span class="el-tag"><slot /></span>', props: ['type', 'size', 'effect'] },
  'el-button': { template: '<button class="el-button"><slot /></button>', props: ['disabled', 'type', 'size', 'text', 'loading'] },
  RichTextEditor: { name: 'RichTextEditor', template: '<div class="rich-text-editor" />' },
  DossierPatientHeader: { name: 'DossierPatientHeader', template: '<div class="dossier-patient-header" />' },
  HdjLineChart: { name: 'HdjLineChart', template: '<div class="hdj-line-chart" />' },
  HtmlPreviewDialog: { name: 'HtmlPreviewDialog', template: '<div class="html-preview-dialog" />' },
}

const EXPECTED_TABS = [
  'Informations générales',
  'Avant la Section A',
  'Section A — Holter glycémique',
  'Section B — Holter tensionnel',
  'Section C — Indice de pression systolique (IPS)',
  'Section D — Électrocardiogramme (ECG)',
  'Section E — Test d’hypotension orthostatique (HO)',
  'Section F — Bilan sanguin / urinaire',
  'Courbes et graphiques',
  'Commentaires',
  'Prochains rendez-vous',
]

describe('FichePratiqueHdjForm – navigation par sections', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function mountForm() {
    return mount(FichePratiqueHdjForm, {
      props: {
        modelValue: {},
        readonly: false,
        contactId: '1',
        contactDisplay: 'DIANE oumar',
        documentId: 'doc-hdj',
      },
      global: { stubs: STUBS },
    })
  }

  it('utilise el-tabs type border-card comme CRH au lieu de DocumentSectionNav', () => {
    const wrapper = mountForm()
    const tabs = wrapper.find('.el-tabs')
    expect(tabs.exists()).toBe(true)
    expect(tabs.attributes('data-type')).toBe('border-card')
    expect(wrapper.findComponent({ name: 'DocumentSectionNav' }).exists()).toBe(false)
  })

  it('affiche exactement les sections existantes du HDJ dans les onglets', () => {
    const wrapper = mountForm()
    const panes = wrapper.findAll('.el-tab-pane')
    expect(panes).toHaveLength(EXPECTED_TABS.length)
    expect(panes.map(p => p.find('.tab-label').text())).toEqual(EXPECTED_TABS)
    expect(panes.map(p => p.find('section h4').text())).toEqual(EXPECTED_TABS)
  })

  it('démarre sur Informations générales et permet de changer d’onglet', async () => {
    const wrapper = mountForm()
    const vm = wrapper.vm as any
    expect(vm.activeSection).toBe('informationsGenerales')
    vm.activeSection = 'bilanSanguin'
    await wrapper.vm.$nextTick()
    expect(vm.activeSection).toBe('bilanSanguin')
  })
})
