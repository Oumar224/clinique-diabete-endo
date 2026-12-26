// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref, nextTick } from 'vue'

// ─── Mock composables ──────────────────────────────────────────────

vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({
    user: ref({ id: 1, nom: 'Dupont', prenom: 'Jean', role: 'MEDECIN' }),
  }),
}))

const mockActivePatient = ref(null)

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: mockActivePatient,
  }),
}))

vi.mock('@/composables/useEncounters', () => ({
  useEncounters: () => ({
    getEncounter: vi.fn().mockResolvedValue(null),
  }),
}))

vi.mock('@/composables/useExport', () => ({
  useExport: () => ({
    exportCrcObesitePdf: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('@/composables/useMedicalStaff', () => ({
  useMedicalStaff: () => ({
    fetchMedicalStaff: vi.fn().mockResolvedValue([]),
  }),
  formatMedecinName: (user: any) => {
    const nom = (user.nom || '').toUpperCase()
    const prenom = user.prenom || ''
    return `${nom} ${prenom}`
  },
}))

vi.mock('@/composables/usePatients', () => ({
  usePatients: () => ({
    updatePatient: vi.fn().mockResolvedValue(undefined),
  }),
}))

const { mockCreateOrReplaceFromGroup, mockFindCrhGroupOrdonnance } = vi.hoisted(() => ({
  mockCreateOrReplaceFromGroup: vi.fn(),
  mockFindCrhGroupOrdonnance: vi.fn(),
}))

vi.mock('@/composables/useOrdonnanceLibre', () => ({
  useOrdonnanceLibre: () => ({
    createOrReplaceFromGroup: mockCreateOrReplaceFromGroup,
    findCrhGroupOrdonnance: mockFindCrhGroupOrdonnance,
  }),
}))

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

// ─── Mock Element Plus ─────────────────────────────────────────────

const { mockConfirm } = vi.hoisted(() => ({
  mockConfirm: vi.fn(),
}))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: mockConfirm },
}))

// ─── Mock @element-plus/icons-vue ──────────────────────────────────

vi.mock('@element-plus/icons-vue', () => ({
  Plus: { name: 'Plus', render: () => null },
  Edit: { name: 'Edit', render: () => null },
  Delete: { name: 'Delete', render: () => null },
  Download: { name: 'Download', render: () => null },
  Printer: { name: 'Printer', render: () => null },
  Close: { name: 'Close', render: () => null },
  ZoomIn: { name: 'ZoomIn', render: () => null },
  ZoomOut: { name: 'ZoomOut', render: () => null },
  Clock: { name: 'Clock', render: () => null },
  TrendCharts: { name: 'TrendCharts', render: () => null },
}))

// ─── Child component stubs ─────────────────────────────────────────

const ChildTabStub = {
  template: '<div class="child-tab-stub" />',
  props: ['data', 'readonly', 'documentId', 'fieldMeta', 'infos', 'objectifs', 'projet', 'examenPhysique', 'vitalSignsHistory', 'bilan', 'maternelles', 'patientId'],
  emits: ['change', 'open-history', 'open-multi-history'],
}

const EL_STUBS: Record<string, any> = {
  'el-tabs': {
    template: '<div class="el-tabs"><slot /></div>',
    props: ['modelValue', 'type'],
    emits: ['update:modelValue'],
  },
  'el-tab-pane': {
    template: '<div class="el-tab-pane"><slot /><slot name="label" /></div>',
    props: ['name', 'label'],
  },
  'el-tag': {
    template: '<span class="el-tag" :type="type" :effect="effect"><slot /></span>',
    props: ['type', 'size', 'effect'],
  },
  'el-button': {
    template: '<button class="el-button" :disabled="disabled" :type="type" :loading="loading" @click="$emit(\'click\', $event)"><slot /></button>',
    props: ['disabled', 'type', 'size', 'text', 'loading'],
    emits: ['click'],
  },
  'el-alert': {
    template: '<div class="el-alert" :title="title" :type="type"><slot /></div>',
    props: ['title', 'type', 'showIcon', 'closable'],
  },
  MotifProfilObesiteTab: ChildTabStub,
  AntecedentsObesiteTab: ChildTabStub,
  ParametresCliniquesObesiteTab: ChildTabStub,
  ComportementAlimentaireObesiteTab: ChildTabStub,
  PsySocialObjectifsObesiteTab: ChildTabStub,
  ConclusionProjetObesiteTab: ChildTabStub,
  SuiviObesiteTab: ChildTabStub,
  EvolutionPonderaleObesiteTab: ChildTabStub,
  ExamensComplementairesTab: ChildTabStub,
  OrdonnanceSortieTab: ChildTabStub,
  AnnexeTab: ChildTabStub,
  DossierPatientHeader: {
    name: 'DossierPatientHeader',
    template: '<div class="dossier-patient-header-stub" />',
    props: ['contactDisplay', 'admission', 'prominent'],
  },
  ParameterHistoryDialog: {
    template: `
      <div v-if="modelValue" class="parameter-history-dialog-stub">
        <h4 class="phd-title">{{ title }}</h4>
        <ul class="phd-entries">
          <li v-for="entry in entries" :key="entry.documentId" class="phd-entry">
            {{ entry.documentLabel }} — {{ entry.value }}
          </li>
        </ul>
      </div>
    `,
    props: ['modelValue', 'title', 'path', 'loading', 'entries'],
    emits: ['update:modelValue'],
  },
  ParameterMultiHistoryDialog: {
    template: `
      <div v-if="modelValue" class="parameter-multi-history-dialog-stub">
        <h4 class="pmhd-title">{{ title }}</h4>
        <ul class="pmhd-series">
          <li v-for="s in series" :key="s.path" class="pmhd-serie">
            {{ s.path }} — {{ s.entries.length }}
          </li>
        </ul>
      </div>
    `,
    props: ['modelValue', 'title', 'series', 'loading'],
    emits: ['update:modelValue'],
  },
}

// ─── Import component ──────────────────────────────────────────────

import CrcObesiteForm from '../CrcObesiteForm.vue'

// ─── Test suite ────────────────────────────────────────────────────

describe('CRC Obésité — field meta et multi', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
    mockIpcInvoke.mockResolvedValue([])
  })

  function wrap(modelValue: Record<string, any> = {}) {
    return mount(CrcObesiteForm, {
      props: { modelValue, readonly: false, contactId: '42', contactDisplay: 'Test Patient', documentId: 'doc-abc' },
      global: { stubs: EL_STUBS },
    })
  }

  it('trace meta.champs après modification et arme le watch après le mount', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    vm.formData.admission.serviceAccueil = 'Endocrinologie'
    await nextTick()
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toBeDefined()
    expect(vm.fieldMeta['admission.serviceAccueil']).toBe(
      vm.formData.meta.champs['admission.serviceAccueil'].updatedAt,
    )
  })

  it('couvre les 13 titres de groupes', async () => {
    const wrapper = wrap()
    await flushPromises()
    expect(Object.keys((wrapper.vm as any).MULTI_GROUP_TITLES)).toHaveLength(13)
  })

  it('ouvre le multi-historique du groupe obesiteEvolution', async () => {
    const wrapper = wrap()
    await flushPromises()
    await (wrapper.vm as any).openMultiHistory('obesiteEvolution')
    expect((wrapper.vm as any).multiHistoryTitle).toContain('Évolution pondérale')
    expect((wrapper.vm as any).multiHistoryDialogOpen).toBe(true)
    expect((wrapper.vm as any).multiHistorySeries.map((s: any) => s.path)).toEqual([
      'evolutionPonderale.lignes.poids',
      'evolutionPonderale.lignes.imc',
      'evolutionPonderale.lignes.tourTaille',
    ])
  })

  it('deep-merge les sous-objets imbriqués manquants (modelValue partiel, pas de crash cetonurie)', async () => {
    const wrapper = wrap({
      bilanInitial: { vitalSignsHistory: [] },
      suivi: { dateConsultation: '2026-01-01' },
    })
    await flushPromises()
    const vm = wrapper.vm as any
    expect(vm.formData.bilanInitial.examenPhysique).toBeTruthy()
    expect(vm.formData.bilanInitial.examenPhysique).toHaveProperty('cetonurie')
    expect(vm.formData.suivi.parametres).toBeTruthy()
    expect(vm.formData.suivi.parametres).toHaveProperty('cetonurie')
    expect(vm.formData.suivi.apports).toBeTruthy()
    wrapper.unmount()
  })
})
