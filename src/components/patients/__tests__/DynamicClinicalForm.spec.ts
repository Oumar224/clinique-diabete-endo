// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick, ref } from 'vue'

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

const { mockFetchParameterHistory, mockFetchParametersHistory } = vi.hoisted(() => ({
  mockFetchParameterHistory: vi.fn(),
  mockFetchParametersHistory: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessage: mockElMessage,
  ElMessageBox: { confirm: mockConfirm },
}))

vi.mock('@/composables/useParameterHistory', () => ({
  fetchParameterHistory: mockFetchParameterHistory,
  fetchParametersHistory: mockFetchParametersHistory,
}))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: vi.fn().mockResolvedValue('/tmp/doc.pdf') }))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: ref({ id: 42, nom: 'Doe', prenom: 'John', civilite: 'M' }),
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
  ParameterHistoryDialog: {
    name: 'ParameterHistoryDialog',
    props: ['modelValue', 'title', 'path', 'loading', 'entries'],
    emits: ['update:modelValue'],
    template: '<div class="parameter-history-dialog-stub" />',
  },
  ParameterMultiHistoryDialog: {
    name: 'ParameterMultiHistoryDialog',
    props: ['modelValue', 'title', 'series', 'loading'],
    emits: ['update:modelValue'],
    template: '<div class="parameter-multi-history-dialog-stub" />',
  },
  ModeVieAtcdWidget: {
    name: 'ModeVieAtcdWidget',
    props: ['data', 'fieldMeta'],
    template: '<div class="mode-vie-widget-stub" />',
  },
  FicheDiabeteWidget: {
    name: 'FicheDiabeteWidget',
    props: ['data', 'fieldMeta'],
    template: '<div class="fiche-diabete-widget-stub" />',
  },
  BilanInitialTab: {
    name: 'BilanInitialTab',
    props: ['data', 'fieldMeta', 'patientId', 'dateDebut', 'dateFin', 'linkVitalCheck', 'readonly'],
    emits: ['change', 'open-history', 'open-multi-history'],
    template: `<div class="bilan-initial-tab-stub"><button class="trigger-history" @click="$emit('open-history', 'bilanInitial.glasgow.ouvertureYeux')">H</button><button class="trigger-multi-history" @click="$emit('open-multi-history', 'glasgow')">M</button></div>`,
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
    mockFetchParameterHistory.mockResolvedValue([])
    mockFetchParametersHistory.mockResolvedValue({})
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
    expect(tabs[0].find('.tab-head').text()).toBe('Section A')
    expect(wrapper.text()).toContain('Section A')
    const renderer = wrapper.findComponent({ name: 'DynamicFormRenderer' })
    expect(renderer.props('schema')).toEqual([{ key: 'f1', label: 'F1', type: 'text' }])
  })

  it('découpe un onglet de schéma en un onglet par section existante', () => {
    const schema = {
      version: 2,
      tabs: [
        {
          key: 'ordonnance',
          title: 'Ordonnance',
          sections: [
            { key: 'medicaments', title: 'Groupes de médicaments', fields: [] },
            { key: 'quantites', title: 'Groupes de quantités', fields: [] },
            { key: 'insulatard', title: 'INSULATARD', fields: [] },
          ],
        },
      ],
    }
    const wrapper = mountForm({ formSchema: schema })
    const tabs = wrapper.findAll('.el-tab-pane')
    expect(tabs).toHaveLength(3)
    expect(tabs.map(t => t.attributes('data-name'))).toEqual(['medicaments', 'quantites', 'insulatard'])
    expect(tabs.map(t => t.find('.tab-head').text())).toEqual([
      'Groupes de médicaments',
      'Groupes de quantités',
      'INSULATARD',
    ])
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

  it('ouvre le dialogue d’historique depuis un widget et charge l’historique du document courant', async () => {
    mockFetchParameterHistory.mockResolvedValue([
      { date: '2026-01-01T10:00:00.000Z', documentId: 'doc-old', documentLabel: 'CRH Diabète', status: 'signed', value: 15 },
    ])
    const schema = {
      version: 2,
      tabs: [{ key: 'bilan', title: 'Bilan Initial', sections: [{ key: 'bilanSection', title: 'Bilan', widget: 'bilanInitial' }] }],
    }
    const wrapper = mountForm({
      formSchema: schema,
      documentType: makeType({ code: 'CRH_DIABETE', label: 'CRH Diabète', formSchema: schema }),
      modelValue: {},
    })
    const btn = wrapper.find('.trigger-history')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await flushPromises()
    const dialog = wrapper.findComponent({ name: 'ParameterHistoryDialog' })
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('path')).toBe('bilanInitial.glasgow.ouvertureYeux')
    expect(String(dialog.props('title'))).toContain('Historique')
    expect(mockFetchParameterHistory).toHaveBeenCalledWith(42, ['CRH_DIABETE'], 'bilanInitial.glasgow.ouvertureYeux')
    expect(dialog.props('entries')).toEqual(expect.arrayContaining([expect.objectContaining({ value: 15 })]))
  })

  it('ouvre le multi-historique depuis un widget et charge les séries du groupe', async () => {
    mockFetchParametersHistory.mockResolvedValue({})
    const schema = {
      version: 2,
      tabs: [{ key: 'bilan', title: 'Bilan Initial', sections: [{ key: 'bilanSection', title: 'Bilan', widget: 'bilanInitial' }] }],
    }
    const wrapper = mountForm({
      formSchema: schema,
      documentType: makeType({ code: 'CRH_DIABETE', label: 'CRH Diabète', formSchema: schema }),
      modelValue: {},
    })
    await wrapper.find('.trigger-multi-history').trigger('click')
    await flushPromises()
    const dialog = wrapper.findComponent({ name: 'ParameterMultiHistoryDialog' })
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('modelValue')).toBe(true)
    expect(String(dialog.props('title'))).toContain('Glasgow')
    expect(mockFetchParametersHistory).toHaveBeenCalledWith(42, ['CRH_DIABETE'], expect.any(Array))
    expect(Array.isArray(dialog.props('series'))).toBe(true)
    expect(dialog.props('series').length).toBeGreaterThan(0)
  })

  it('normalise les données par défaut des formulaires CRH/CRC v2 pour les widgets', async () => {
    const schema = {
      version: 2,
      tabs: [
        { key: 'modeVie', title: 'Mode de Vie / ATCD', sections: [{ key: 'modeVie', title: 'Mode de vie', widget: 'modeVieAtcd' }] },
        { key: 'bilan', title: 'Bilan Initial', sections: [{ key: 'bilan', title: 'Bilan', widget: 'bilanInitial' }] },
        { key: 'fiche', title: 'Fiche Diabète', sections: [{ key: 'fiche', title: 'Fiche', widget: 'ficheDiabete' }] },
      ],
    }
    const wrapper = mountForm({
      formSchema: schema,
      documentType: makeType({ code: 'CRC_DIABETE', label: 'CRC Diabète', formSchema: schema }),
      modelValue: {},
    })
    await nextTick()
    const modeData = wrapper.findComponent({ name: 'ModeVieAtcdWidget' }).props('data')
    expect(modeData.autonomieSL).toEqual(expect.objectContaining({ alimentation: 'Autonome' }))
    expect(Array.isArray(modeData.allergies)).toBe(true)
    expect(Array.isArray(modeData.antecedents)).toBe(true)
    const ficheData = wrapper.findComponent({ name: 'FicheDiabeteWidget' }).props('data')
    expect(Array.isArray(ficheData.tabacHistory)).toBe(true)
    expect(Array.isArray(ficheData.medicamentsHistory)).toBe(true)
    const bilanData = wrapper.findComponent({ name: 'BilanInitialTab' }).props('data')
    expect(bilanData.glasgow).toEqual(expect.objectContaining({ ouvertureYeux: 4, reponseVerbale: 5, reponseMotrice: 6 }))
    expect(Array.isArray(bilanData.vitalSignsHistory)).toBe(true)
    expect(Array.isArray(bilanData.glasgowHistory)).toBe(true)
  })

  it('préserve les valeurs existantes et normalise les allergies/antécédents legacy', async () => {
    const schema = {
      version: 2,
      tabs: [
        { key: 'modeVie', title: 'Mode de Vie / ATCD', sections: [{ key: 'modeVie', title: 'Mode de vie', widget: 'modeVieAtcd' }] },
        { key: 'bilan', title: 'Bilan Initial', sections: [{ key: 'bilan', title: 'Bilan', widget: 'bilanInitial' }] },
        { key: 'fiche', title: 'Fiche Diabète', sections: [{ key: 'fiche', title: 'Fiche', widget: 'ficheDiabete' }] },
      ],
    }
    const wrapper = mountForm({
      formSchema: schema,
      documentType: makeType({ code: 'CRC_DIABETE', label: 'CRC Diabète', formSchema: schema }),
      modelValue: {
        modeVieAtcd: {
          autonomieSL: { alimentation: 'Aide partielle' },
          allergies: 'Pénicilline',
          antecedents: 'Diabète',
        },
        bilanInitial: { glasgow: { ouvertureYeux: 3 }, scoreDouleur: 7 },
        ficheDiabete: { tabacHistory: [{ _key: 't1', date: '2026-01-01' }] },
      },
    })
    await nextTick()
    const modeData = wrapper.findComponent({ name: 'ModeVieAtcdWidget' }).props('data')
    expect(modeData.autonomieSL.alimentation).toBe('Aide partielle')
    expect(modeData.autonomieSL.hygiene).toBe('Autonome')
    expect(Array.isArray(modeData.allergies)).toBe(true)
    expect(modeData.allergies).toHaveLength(1)
    expect(Array.isArray(modeData.antecedents)).toBe(true)
    expect(modeData.antecedents).toHaveLength(1)
    const ficheData = wrapper.findComponent({ name: 'FicheDiabeteWidget' }).props('data')
    expect(ficheData.tabacHistory).toHaveLength(1)
    const bilanData = wrapper.findComponent({ name: 'BilanInitialTab' }).props('data')
    expect(bilanData.glasgow.ouvertureYeux).toBe(3)
    expect(bilanData.glasgow.reponseVerbale).toBe(5)
    expect(bilanData.scoreDouleur).toBe(7)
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
