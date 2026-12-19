// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import AuditLogView from '../AuditLogView.vue'
import type { AuditLogDTO } from '@/composables/useAuditLog'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

const stubs = {
  ArrowDown: { template: '<span class="icon-arrow" />' },
  Setting: { template: '<span class="icon-setting" />' },
  'el-button': {
    template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>',
    emits: ['click'],
  },
  'el-icon': { template: '<span class="el-icon-stub"><slot /></span>' },
  'el-dropdown': {
    template: `<div class="el-dropdown-stub">
      <slot />
      <button class="export-csv" @click="$emit('command', 'csv')">csv</button>
      <button class="export-xlsx" @click="$emit('command', 'xlsx')">xlsx</button>
    </div>`,
    emits: ['command'],
    props: ['disabled'],
  },
  'el-dropdown-menu': { template: '<div class="el-dropdown-menu-stub"><slot /></div>' },
  'el-dropdown-item': { template: '<div class="el-dropdown-item-stub"><slot /></div>' },
  'el-table': {
    template: `<div class="el-table-stub">
      <button v-for="(row, i) in data" :key="i" class="audit-row" @click="$emit('row-click', row)">row-{{ i }}</button>
      <slot />
    </div>`,
    props: ['data'],
    emits: ['row-click'],
  },
  'el-table-column': {
    template: '<div class="el-table-column-stub" :data-label="label"></div>',
    props: ['label', 'width', 'minWidth', 'align'],
  },
  'el-pagination': {
    template: '<div class="el-pagination-stub"><button class="next-page" @click="$emit(\'current-change\', 2)">next</button></div>',
    emits: ['current-change'],
  },
  'audit-log-filters': {
    template: `<div class="audit-filters-stub">
      <button class="apply-filters" @click="$emit('change', { status: 'success', search: 'diallo' })">apply</button>
    </div>`,
    props: ['modelValue', 'loading'],
    emits: ['change', 'update:modelValue', 'reset'],
  },
  'audit-log-detail-dialog': {
    template: '<div v-if="modelValue" class="detail-dialog-stub">detail: {{ detail && detail.id }}</div>',
    props: ['modelValue', 'detail', 'loading', 'error'],
    emits: ['update:modelValue'],
  },
  'audit-log-purge-dialog': {
    template: `<div v-if="modelValue" class="purge-dialog-stub">
      <span class="retention-value">{{ retentionDays }}</span>
      <button class="save-retention" @click="$emit('save-retention', 14)">save</button>
      <button class="do-purge" @click="$emit('purge', {})">purge</button>
    </div>`,
    props: ['modelValue', 'retentionDays', 'saving', 'purging'],
    emits: ['update:modelValue', 'save-retention', 'purge'],
  },
}

function makeLog(overrides: Partial<AuditLogDTO> = {}): AuditLogDTO {
  return {
    id: 'log-1',
    timestamp: '2026-01-15T09:30:00.000Z',
    userId: 3,
    userNom: 'Diallo',
    userPrenom: 'Mamadou',
    userRole: 'MEDECIN',
    model: 'patients',
    resId: 42,
    method: 'create',
    status: 'success',
    durationMs: 1500,
    channel: 'patients:create',
    actionLabel: 'Création',
    ...overrides,
  }
}

function callsFor(channel: string) {
  return mockIpcInvoke.mock.calls.filter(([name]) => name === channel)
}

async function mountView() {
  const wrapper = mount(AuditLogView, {
    global: { stubs, directives: { loading: {} } },
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('AuditLogView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockReset()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'audit-logs:list') {
        return Promise.resolve({
          items: [makeLog(), makeLog({ id: 'log-2', method: 'unlink', status: 'error', channel: 'patients:delete' })],
          total: 2,
          page: 1,
          pageSize: 10,
        })
      }
      if (channel === 'audit-logs:get') return Promise.resolve(makeLog({ lines: [] }))
      if (channel === 'audit-logs:get-retention') return Promise.resolve({ days: 7 })
      if (channel === 'audit-logs:set-retention') return Promise.resolve({ success: true, days: 14 })
      if (channel === 'audit-logs:purge') return Promise.resolve({ success: true, deleted: 4 })
      if (channel === 'audit-logs:export') {
        return Promise.resolve({ success: true, fileName: 'journal.csv', contentBase64: 'Y29sdW1uCg==' })
      }
      return Promise.resolve(undefined)
    })
    ;(globalThis.URL as any).createObjectURL = vi.fn(() => 'blob:journal')
    ;(globalThis.URL as any).revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  it('affiche le titre, les colonnes et le nombre total d’entrées', async () => {
    const wrapper = await mountView()

    expect(wrapper.find('.cde-page-title').text()).toBe("Journal d'activité")
    expect(wrapper.findAll('.el-table-column-stub').map((node) => node.attributes('data-label'))).toEqual([
      'Date',
      'Utilisateur',
      'Action',
      'Objet concerné',
      'Statut',
    ])
    expect(wrapper.findAll('.audit-row')).toHaveLength(2)
    expect(wrapper.text()).toContain('2 entrée(s)')
    expect(callsFor('audit-logs:list')).toHaveLength(1)
    expect(callsFor('audit-logs:get-retention')).toHaveLength(1)
  })

  it(' recharge la page 1 quand les filtres changent', async () => {
    const wrapper = await mountView()
    await wrapper.find('.next-page').trigger('click')
    await flushPromises()
    expect(callsFor('audit-logs:list').at(-1)?.[1]).toMatchObject({ page: 2 })

    await wrapper.find('.apply-filters').trigger('click')
    await flushPromises()

    expect(callsFor('audit-logs:list').at(-1)?.[1]).toMatchObject({
      status: 'success',
      search: 'diallo',
      page: 1,
    })
  })

  it('ouvre le détail au clic sur une ligne', async () => {
    const wrapper = await mountView()
    await wrapper.findAll('.audit-row')[0].trigger('click')
    await flushPromises()

    expect(callsFor('audit-logs:get')).toEqual([
      expect.arrayContaining(['audit-logs:get', { id: 'log-1' }, { silent: true }]),
    ])
    expect(wrapper.find('.detail-dialog-stub').exists()).toBe(true)
    expect(wrapper.find('.detail-dialog-stub').text()).toContain('log-1')
  })

  it('exporte en CSV et en Excel depuis le menu déroulant', async () => {
    const wrapper = await mountView()

    await wrapper.find('.export-csv').trigger('click')
    await flushPromises()
    expect(callsFor('audit-logs:export').at(-1)?.[1]).toMatchObject({ format: 'csv' })

    await wrapper.find('.export-xlsx').trigger('click')
    await flushPromises()
    expect(callsFor('audit-logs:export').at(-1)?.[1]).toMatchObject({ format: 'xlsx' })
    expect(callsFor('audit-logs:export')).toHaveLength(2)
  })

  it('modifie la rétention et purge avec affichage du nombre supprimé', async () => {
    const wrapper = await mountView()
    const purgeButton = wrapper.findAll('button').find((button) => button.text().includes('Conservation & nettoyage'))
    expect(purgeButton).toBeDefined()

    await purgeButton!.trigger('click')
    expect(wrapper.find('.purge-dialog-stub').exists()).toBe(true)
    expect(wrapper.find('.retention-value').text()).toBe('7')

    await wrapper.find('.save-retention').trigger('click')
    await flushPromises()
    expect(callsFor('audit-logs:set-retention')).toEqual([
      expect.arrayContaining(['audit-logs:set-retention', { days: 14 }, { silent: true }]),
    ])
    expect(wrapper.find('.retention-value').text()).toBe('14')

    await wrapper.find('.do-purge').trigger('click')
    await flushPromises()
    expect(callsFor('audit-logs:purge')).toEqual([
      expect.arrayContaining(['audit-logs:purge', {}, { silent: true }]),
    ])
    expect(wrapper.text()).toContain('4 entrée(s) supprimée(s)')
    expect(wrapper.find('.purge-dialog-stub').exists()).toBe(false)
    expect(callsFor('audit-logs:list')).toHaveLength(2)
  })
})
