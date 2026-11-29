// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { formatDate } from '@/utils/date'
import type { PrescriptionSortie } from '@/types/crh-diabete'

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
    exportCrcGestaPdf: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('@/composables/useMedicalStaff', () => ({
  fetchMedicalStaff: vi.fn().mockResolvedValue([]),
  formatMedecinName: (user: any) => {
    const nom = (user.nom || '').toUpperCase()
    const prenom = user.prenom || ''
    return `${nom} ${prenom}`
  },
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

// ─── Mock @element-plus/icons-vue (imported by HtmlPreviewDialog) ──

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
  ArrowDown: { name: 'ArrowDown', render: () => null },
}))

// ─── Child component stubs ─────────────────────────────────────────

const ChildTabStub = {
  template: '<div class="child-tab-stub" />',
  props: ['data', 'readonly', 'documentId', 'fieldMeta'],
  emits: ['change'],
}

const MaterniteGestaTabStub: any = {
  name: 'MaterniteGestaTab',
  template: '<div class="child-tab-stub" />',
  props: ['maternelles', 'bilan', 'readonly', 'patientId', 'fieldMeta'],
  emits: ['change', 'open-history', 'open-multi-history'],
}

const EquilibreGlycemiqueGestaTabStub: any = {
  name: 'EquilibreGlycemiqueGestaTab',
  template: '<div class="child-tab-stub" />',
  props: ['data', 'readonly', 'fieldMeta'],
  emits: ['change', 'open-history', 'open-multi-history'],
}

const PriseEnChargeGestaTabStub: any = {
  name: 'PriseEnChargeGestaTab',
  template: '<div class="child-tab-stub" />',
  props: ['data', 'examenCliniqueTexte', 'readonly', 'fieldMeta'],
  emits: ['change', 'update:examenCliniqueTexte', 'open-history', 'open-multi-history'],
}

const ConclusionGestaTabStub: any = {
  name: 'ConclusionGestaTab',
  template: '<div class="child-tab-stub" />',
  props: ['data', 'readonly', 'fieldMeta'],
  emits: ['change', 'open-history', 'open-multi-history'],
}

const OrdonnanceSortieTabStub: any = {
  name: 'OrdonnanceSortieTab',
  template: '<div class="child-tab-stub" />',
  props: ['data', 'readonly', 'patientId', 'dateEntree', 'fieldMeta'],
  emits: ['generate', 'generate-item', 'change'],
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
  MotifDiagnosticGestaTab: ChildTabStub,
  MaterniteGestaTab: MaterniteGestaTabStub,
  EquilibreGlycemiqueGestaTab: EquilibreGlycemiqueGestaTabStub,
  EchoComplicationsGestaTab: ChildTabStub,
  PriseEnChargeGestaTab: PriseEnChargeGestaTabStub,
  ConclusionGestaTab: ConclusionGestaTabStub,
  ExamensComplementairesTab: ChildTabStub,
  OrdonnanceSortieTab: OrdonnanceSortieTabStub,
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

import CrcGestaForm from '../CrcGestaForm.vue'

// ─── Test suite ────────────────────────────────────────────────────

describe('CRC Gesta — field meta et multi', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
    mockIpcInvoke.mockResolvedValue([])
  })

  function wrap(modelValue: Record<string, any> = {}) {
    return mount(CrcGestaForm, {
      props: { modelValue, readonly: false, contactId: '42', contactDisplay: 'Test Patient', documentId: 'doc-abc' },
      global: { stubs: EL_STUBS },
    })
  }

  it('trace meta.champs et expose fieldMeta', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    vm.formData.admission.serviceAccueil = 'Maternité'
    await nextTick()
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toBeDefined()
    expect(vm.fieldMeta['admission.serviceAccueil']).toBe(
      vm.formData.meta.champs['admission.serviceAccueil'].updatedAt,
    )
  })

  it('rend le dialogue multi et couvre les 13 groupes', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    expect(Object.keys(vm.MULTI_GROUP_TITLES)).toHaveLength(13)
    await vm.openMultiHistory('equilibreGesta')
    expect(vm.multiHistoryTitle).toContain('Équilibre glycémique')
    expect(vm.multiHistoryDialogOpen).toBe(true)
    expect(vm.multiHistorySeries).toHaveLength(7)
  })

  it('utilise les codes CRC_GESTA, CRC_OBESITE, CRC_DIABETE', async () => {
    const wrapper = wrap()
    await flushPromises()
    expect((wrapper.vm as any).CRC_DOCUMENT_TYPE_CODES).toEqual(['CRC_GESTA', 'CRC_OBESITE', 'CRC_DIABETE'])
  })
})
