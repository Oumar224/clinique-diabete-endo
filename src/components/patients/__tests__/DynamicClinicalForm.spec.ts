// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'

const { mockConfirm, mockPreviewOpen, mockValidate } = vi.hoisted(() => ({
  mockConfirm: vi.fn(),
  mockPreviewOpen: vi.fn(),
  mockValidate: vi.fn(),
}))

const mockElMessage = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessage: mockElMessage,
  ElMessageBox: { confirm: mockConfirm },
}))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: vi.fn().mockResolvedValue('/tmp/doc.pdf') }))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: { id: 42, nom: 'Doe', prenom: 'John', civilite: 'M' },
    age: 45,
  }),
}))

import { ipcInvoke } from '@/utils/ipc'
import DynamicClinicalForm from '../DynamicClinicalForm.vue'

const slotStub = { template: '<div><slot /></div>' }

const EL_STUBS: Record<string, any> = {
  'el-tabs': {
    props: ['modelValue', 'type'],
    template: '<div class="el-tabs"><slot /></div>',
  },
  'el-tab-pane': {
    props: ['name', 'label'],
    template: '<div class="el-tab-pane" :data-name="name"><div class="tab-head"><slot name="label" /></div><slot /></div>',
  },
  'el-tag': {
    props: ['type', 'size', 'effect'],
    template: '<span class="el-tag"><slot /></span>',
  },
  'el-button': {
    props: ['type', 'size', 'text', 'loading', 'disabled'],
    emits: ['click'],
    template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  DossierPatientHeader: {
    props: ['contactDisplay', 'admission', 'prominent'],
    template: '<div class="patient-header" />',
  },
  HtmlPreviewDialog: {
    name: 'HtmlPreviewDialog',
    props: ['title', 'channel', 'downloadChannel', 'params'],
    template: '<div class="html-preview-dialog-stub" />',
    methods: { open: mockPreviewOpen },
  },
  DynamicFormRenderer: {
    name: 'DynamicFormRenderer',
    props: ['schema', 'modelValue', 'disabled'],
    emits: ['update:modelValue'],
    template: '<div class="dfr-stub" />',
    methods: { validate: mockValidate },
  },
  AdmissionWidget: {
    name: 'AdmissionWidget',
    template: '<div class="admission-widget-stub" />',
  },
  CrcObesiteForm: {
    name: 'CrcObesiteForm',
    props: ['modelValue', 'readonly', 'resigning', 'hideHeader', 'contactId', 'contactDisplay', 'documentId', 'documentCreatedAt'],
    emits: ['update:modelValue', 'save', 'sign', 'close'],
    template: '<div class="crc-obesite-stub" />',
  },
  CrcGestaForm: {
    name: 'CrcGestaForm',
    props: ['modelValue', 'readonly', 'resigning', 'hideHeader', 'contactId', 'contactDisplay', 'documentId', 'documentCreatedAt'],
    emits: ['update:modelValue', 'save', 'sign', 'close'],
    template: '<div class="crc-gesta-stub" />',
  },
  OrdonnanceSortieTab: {
    name: 'OrdonnanceSortieTab',
    props: ['data', 'readonly', 'fieldMeta', 'patientId', 'dateEntree'],
    emits: ['change', 'generate', 'generate-item'],
    template: '<div class="ordonnance-sortie-tab-stub" />',
  },
}

function makeType(overrides: Record<string, any> = {}) {
  return {
    id: 'dt-1',
    code: 'DYNAMIC_TYPE',
    label: 'Type dynamique',
    category: 'consultation',
    formSchema: { version: 2, tabs: [] },
    ...overrides,
  } as any
}

function mountForm({
  formSchema = { version: 2, tabs: [] },
  modelValue = {},
  readonly = false,
  resigning = false,
  hideHeader = false,
  documentType = makeType({ formSchema }),
  types = null as any[] | null,
}: Record<string, any> = {}) {
  return mount(DynamicClinicalForm, {
    props: {
      modelValue,
      readonly,
      resigning,
      hideHeader,
      documentType,
      schema: formSchema,
      types: types ?? [documentType],
      documentId: 'doc-1',
      contactDisplay: 'John Doe',
    },
    global: { stubs: { ...EL_STUBS } },
    attachTo: document.body,
  })
}

describe('DynamicClinicalForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockValidate.mockResolvedValue(true)
    mockConfirm.mockResolvedValue(true)
  })

  it('rend les onglets, sections et champs du schéma v2', () => {
    const schema = {
      version: 2,
      tabs: [
        {
          key: 't1',
          title: 'Onglet Un',
          sections: [
            { key: 's1', title: 'Section A', fields: [{ key: 'f1', label: 'F1', type: 'text' }] },
          ],
        },
      ],
    }
    const wrapper = mountForm({ formSchema: schema })
    const tabs = wrapper.findAll('.el-tab-pane')
    expect(tabs).toHaveLength(1)
    expect(tabs[0].attributes('data-name')).toBe('t1')
    expect(wrapper.text()).toContain('Onglet Un')
    expect(wrapper.text()).toContain('Section A')
    const renderer = wrapper.findComponent({ name: 'DynamicFormRenderer' })
    expect(renderer.props('schema')).toEqual([{ key: 'f1', label: 'F1', type: 'text' }])
  })

  it('résout l’héritage extends et masque les onglets hiddenTabs', () => {
    const baseType = makeType({
      code: 'CRH_DIABETE',
      label: 'CRH Diabète',
      formSchema: {
        version: 2,
        tabs: [
          { key: 'admission', title: 'Admission', sections: [{ key: 'a', fields: [] }] },
          { key: 'ficheDiabete', title: 'Diabète', sections: [{ key: 'd', fields: [] }] },
        ],
      },
    })
    const variantType = makeType({
      code: 'CRH_CARDIO',
      label: 'CRH Cardio',
      formSchema: { version: 2, extends: 'CRH_DIABETE', hiddenTabs: ['ficheDiabete'] },
    })
    const wrapper = mountForm({
      formSchema: variantType.formSchema,
      documentType: variantType,
      types: [baseType, variantType],
    })
    const names = wrapper.findAll('.el-tab-pane').map(t => t.attributes('data-name'))
    expect(names).toContain('admission')
    expect(names).not.toContain('ficheDiabete')
  })

  it('affiche les champs personnalisés dans un onglet dédié', () => {
    const schema = {
      version: 2,
      tabs: [{ key: 't1', title: 'Onglet', sections: [{ key: 's1', fields: [] }] }],
      customFields: [{ key: 'custom_note', label: 'Note custom', type: 'text' }],
    }
    const wrapper = mountForm({ formSchema: schema })
    const panes = wrapper.findAll('.el-tab-pane')
    const customPane = panes.find(p => p.text().includes('Champs personnalisés'))
    expect(customPane).toBeDefined()
    const renderer = wrapper.findAllComponents({ name: 'DynamicFormRenderer' }).find(r =>
      r.props('schema')?.some((f: any) => f.key === 'custom_note'),
    )
    expect(renderer).toBeDefined()
  })

  it('rend un widget composite enregistré pour une section avec widget', () => {
    const schema = {
      version: 2,
      tabs: [
        {
          key: 'tabAdmission',
          title: 'Admission',
          sections: [{ key: 'secAdm', widget: 'admission' }],
        },
      ],
    }
    const wrapper = mountForm({ formSchema: schema })
    expect(wrapper.find('.admission-widget-stub').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'DynamicFormRenderer' }).exists()).toBe(false)
  })

  it('émet save avec les données du formulaire', async () => {
    const wrapper = mountForm({
      modelValue: { reason: 'Douleur thoracique' },
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const saveBtn = wrapper.findAll('button').find(b => b.text().includes('Enregistrer Brouillon'))
    await saveBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('save')).toBeDefined()
    expect(wrapper.emitted('save')![0][0]).toEqual({ reason: 'Douleur thoracique' })
  })

  it('n’émet pas save et affiche un avertissement si la validation échoue', async () => {
    mockValidate.mockResolvedValue(false)
    const wrapper = mountForm({
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const saveBtn = wrapper.findAll('button').find(b => b.text().includes('Enregistrer Brouillon'))
    await saveBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(mockElMessage.warning).toHaveBeenCalled()
  })

  it('demande confirmation puis émet save et sign', async () => {
    const wrapper = mountForm({
      modelValue: { reason: 'X' },
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const signBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Signer')
    await signBtn!.trigger('click')
    await flushPromises()
    expect(mockConfirm).toHaveBeenCalled()
    expect(wrapper.emitted('save')).toBeDefined()
    expect(wrapper.emitted('sign')).toBeDefined()
  })

  it('n’émet pas sign si la confirmation est annulée', async () => {
    mockConfirm.mockRejectedValue(new Error('cancel'))
    const wrapper = mountForm({
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const signBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Signer')
    await signBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('sign')).toBeUndefined()
  })

  it('affiche Resigner et la mention signé en re-signature', () => {
    const wrapper = mountForm({
      resigning: true,
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    expect(wrapper.text()).toContain('Signé')
    expect(wrapper.findAll('button').some(b => b.text().trim() === 'Resigner')).toBe(true)
  })

  it('en readonly : bouton Enregistrer Brouillon désactivé et pas de bouton Signer', () => {
    const wrapper = mountForm({
      readonly: true,
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const buttons = wrapper.findAll('button')
    const saveBtn = buttons.find(b => b.text().includes('Enregistrer Brouillon'))
    expect(saveBtn!.attributes('disabled')).toBeDefined()
    expect(buttons.some(b => b.text().trim() === 'Signer')).toBe(false)
  })

  it('masque l’en-tête si hideHeader et ferme via le bouton Fermer', async () => {
    const wrapper = mountForm({
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const closeBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Fermer')
    await closeBtn!.trigger('click')
    expect(wrapper.emitted('close')).toBeDefined()

    const hidden = mountForm({
      hideHeader: true,
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    expect(hidden.find('.clinical-form__header').exists()).toBe(false)
  })

  it('Lot 1-bis : rend un widget standalone (CRC Obésité) sans en-tête/pied du moteur et relaie les événements', async () => {
    const schema = {
      version: 2,
      tabs: [
        {
          key: 'form',
          title: 'CRC Obésité',
          sections: [{ key: 'crcObesiteSection', title: 'Formulaire', widget: 'CrcObesiteForm' }],
        },
      ],
    }
    const wrapper = mountForm({
      formSchema: schema,
      documentType: makeType({ code: 'CRC_OBESITE', label: 'CRC Obésité', formSchema: schema }),
      modelValue: { motif: 'test' },
    })
    expect(wrapper.find('.crc-obesite-stub').exists()).toBe(true)
    expect(wrapper.find('.clinical-form__header').exists()).toBe(false)
    expect(wrapper.find('.clinical-form__footer').exists()).toBe(false)

    const child = wrapper.findComponent({ name: 'CrcObesiteForm' })
    child.vm.$emit('save', { motif: 'modifié' })
    child.vm.$emit('sign')
    child.vm.$emit('close')
    expect(wrapper.emitted('save')![0][0]).toEqual({ motif: 'modifié' })
    expect(wrapper.emitted('sign')).toBeDefined()
    expect(wrapper.emitted('close')).toBeDefined()
  })

  it('Lot 1-bis : Ordonnance Libre utilise le schéma dynamique et le widget ordonnance', () => {
    const schema = {
      version: 2,
      tabs: [
        {
          key: 'ordonnance',
          title: 'Ordonnance',
          sections: [{ key: 'ordonnanceSection', title: 'Ordonnance', widget: 'ordonnance' }],
        },
      ],
    }
    const wrapper = mountForm({
      formSchema: schema,
      modelValue: {},
      documentType: makeType({ code: 'ORDONNANCE_LIBRE', label: 'Ordonnance Libre', formSchema: schema }),
    })
    const tab = wrapper.findComponent({ name: 'OrdonnanceSortieTab' })
    expect(tab.exists()).toBe(true)
    expect(tab.props('data')).toEqual([])
    expect(Array.isArray(wrapper.emitted('update:modelValue')?.at(-1)?.[0]?.ordonnanceSortie)).toBe(true)
  })

  it('propage automatiquement les doses du protocole avec le facteur de pondération', async () => {
    const schema = {
      version: 2,
      tabs: [{
        key: 'protocole',
        title: 'Protocole',
        sections: [{
          key: 'grille',
          title: 'Grille',
          fields: [
            { key: 'facteurPonderation', label: 'Facteur de pondération', type: 'number' },
            ...[0, 1, 2, 3, 4, 5, 6].flatMap(row => [0, 1, 2].map(col => ({
              key: 'dose_' + row + '_' + col, label: 'Dose ' + row + '_' + col, type: 'number',
            }))),
          ],
        }],
      }],
    }
    const wrapper = mountForm({
      formSchema: schema,
      modelValue: {},
      documentType: makeType({ code: 'protocole-insuline-lente', label: 'Protocole LENTE', formSchema: schema }),
    })
    const renderer = wrapper.findComponent({ name: 'DynamicFormRenderer' })
    renderer.vm.$emit('update:modelValue', { facteurPonderation: 0.01, dose_0_0: 10, dose_0_1: 4, dose_0_2: 6 })
    await nextTick()
    await nextTick()
    const last = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as Record<string, any>
    expect(last.dose_1_0).toBe(10.01)
    expect(last.dose_6_0).toBe(10.06)
    expect(last.dose_1_1).toBe(4.01)
    expect(last.dose_1_2).toBe(6.01)
  })

  it('charge les types et résout toutes les sections d’une variante CRH (extends) sans prop types', async () => {
    const baseType = makeType({
      code: 'CRH_DIABETE',
      label: 'CRH Diabète',
      formSchema: {
        version: 2,
        tabs: [
          { key: 'admission', title: 'Admission', sections: [{ key: 'admissionSection', title: 'Admission', fields: [] }] },
          { key: 'ficheDiabete', title: 'Fiche Diabète', sections: [{ key: 'diabeteSection', title: 'Diabète', fields: [] }] },
          { key: 'bilanInitial', title: 'Bilan Initial', sections: [{ key: 'bilanSection', title: 'Bilan Initial', fields: [] }] },
          { key: 'sortie', title: 'Sortie', sections: [{ key: 'sortieSection', title: 'Sortie', fields: [] }] },
        ],
      },
    })
    const variantType = makeType({
      code: 'CRH_MED_GEN',
      label: 'Compte-Rendu d’Hospitalisation — Médecine générale',
      formSchema: { version: 2, extends: 'CRH_DIABETE', hiddenTabs: ['ficheDiabete'] },
    })
    ;(ipcInvoke as any).mockResolvedValueOnce([baseType, variantType])

    const wrapper = mount(DynamicClinicalForm, {
      props: { modelValue: {}, readonly: false, documentType: variantType, schema: variantType.formSchema },
      global: { stubs: { ...EL_STUBS } },
    })
    await flushPromises()
    await nextTick()

    expect(ipcInvoke).toHaveBeenCalledWith('clinical-documents:get-types')
    expect(wrapper.findAll('.el-tab-pane').map(t => t.attributes('data-name'))).toEqual([
      'admission', 'bilanInitial', 'sortie',
    ])
    expect(wrapper.text()).toContain('Admission')
    expect(wrapper.text()).not.toContain('Fiche Diabète')
  })

  it('ouvre l’aperçu via HtmlPreviewDialog', async () => {
    const wrapper = mountForm({
      formSchema: { version: 2, tabs: [{ key: 't', sections: [{ key: 's', fields: [] }] }] },
    })
    const previewBtn = wrapper.findAll('button').find(b => b.text().includes('Prévisualisation'))
    await previewBtn!.trigger('click')
    expect(mockPreviewOpen).toHaveBeenCalled()
  })
})
