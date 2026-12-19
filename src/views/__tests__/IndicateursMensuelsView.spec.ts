// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockIpcInvoke = vi.hoisted(() => vi.fn())
const mockExportExcel = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const mockExportPdf = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const mockElMessage = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({ ElMessage: mockElMessage, ElMessageBox: { confirm: vi.fn() } }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: {}, path: '/app/indicateurs-mensuels' }),
}))
vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({ user: { value: { id: 1, role: 'COMPTABLE' } } }),
}))
vi.mock('@/composables/useExport', async () => {
  const vue = await vi.importActual<typeof import('vue')>('vue')
  return {
    useExport: () => ({
      exportingIndicateurs: vue.ref(false),
      exportingIndicateursPdf: vue.ref(false),
      exportIndicateursExcel: mockExportExcel,
      exportIndicateursPdf: mockExportPdf,
    }),
  }
})

import IndicateursMensuelsView from '../IndicateursMensuelsView.vue'

const MONTHLY = {
  annee: 2026,
  lignes: [
    { metric: 'soins_ambulatoires', mois: [10, 20, 30, 0, null, null, null, null, null, null, null, null], total: 60 },
    { metric: 'ecg', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], total: 78 },
  ],
  totaux_mois: [11, 22, 33, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  total: 138,
}

const STUBS = {
  'el-date-picker': { template: '<input class="year-picker" readonly />' },
  'el-button': {
    template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>',
    emits: ['click'],
  },
}

describe('IndicateursMensuelsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'indicateurs:mensuels') return Promise.resolve(MONTHLY)
      return Promise.resolve(null)
    })
  })

  it('charge le détail mensuel de l’année par défaut et affiche les lignes', async () => {
    const wrapper = mount(IndicateursMensuelsView, { global: { stubs: STUBS } })
    await flushPromises()

    const currentYear = new Date().getFullYear()
    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'indicateurs:mensuels',
      { annee: currentYear },
      { silent: true },
    )
    expect(wrapper.text()).toContain('Indicateurs mensuels')
    expect(wrapper.text()).toContain('Soins ambulatoires')
    expect(wrapper.text()).toContain('ECG')
    expect(wrapper.find('[data-metric="soins_ambulatoires"]').text()).toContain('60')
    expect(wrapper.find('.im-total-row').text()).toContain('138')
  })

  it('exporte le rapport PDF et le classeur Excel de l’année sélectionnée', async () => {
    const wrapper = mount(IndicateursMensuelsView, { global: { stubs: STUBS } })
    await flushPromises()
    const currentYear = new Date().getFullYear()

    await wrapper.find('[data-test="export-pdf"]').trigger('click')
    await flushPromises()
    expect(mockExportPdf).toHaveBeenCalledWith({
      fromYear: currentYear,
      toYear: currentYear,
      annee: currentYear,
    })

    await wrapper.find('[data-test="export-excel"]').trigger('click')
    await flushPromises()
    expect(mockExportExcel).toHaveBeenCalledWith({ fromYear: currentYear, toYear: currentYear })
  })

  it('affiche l’erreur du backend et permet de réessayer', async () => {
    mockIpcInvoke.mockRejectedValueOnce(new Error('Base indisponible'))
    const wrapper = mount(IndicateursMensuelsView, { global: { stubs: STUBS } })
    await flushPromises()
    expect(wrapper.text()).toContain('Base indisponible')

    mockIpcInvoke.mockResolvedValueOnce(MONTHLY)
    await wrapper.find('.im-error__retry').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Soins ambulatoires')
  })
})
