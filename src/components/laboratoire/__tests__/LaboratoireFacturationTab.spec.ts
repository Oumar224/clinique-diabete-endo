// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { cloneVNode, h } from 'vue'
import LaboratoireFacturationTab from '../LaboratoireFacturationTab.vue'

const { mockIpcInvoke } = vi.hoisted(() => ({
  mockIpcInvoke: vi.fn(),
}))

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

vi.mock('@element-plus/icons-vue', () => ({
  Refresh: { name: 'Refresh', render: () => null },
  Plus: { name: 'Plus', render: () => null },
  Search: { name: 'Search', render: () => null },
}))

/**
 * `el-table` stub qui rejoue le slot par défaut pour chaque ligne, comme dans
 * `PharmacieComptabiliteTab.spec.ts` : c'est ce qui rend les boutons d'action
 * cliquables ligne par ligne.
 */
const stubs = {
  'el-table': {
    props: ['data', 'emptyText'],
    setup(props: any, { slots }: any) {
      return () =>
        h(
          'div',
          { class: 'el-table' },
          (props.data || []).map((row: any, rowIndex: number) =>
            h(
              'div',
              { class: 'el-table__row', key: rowIndex },
              (slots.default?.() ?? []).map((vnode: any, columnIndex: number) =>
                cloneVNode(vnode, { row, key: `${rowIndex}-${columnIndex}` }),
              ),
            ),
          ),
        )
    },
  },
  'el-table-column': {
    template: '<div class="el-table-column" :data-label="label"><slot :row="row" /></div>',
    props: ['row', 'label', 'prop', 'width', 'minWidth', 'align', 'fixed', 'size'],
  },
  'el-button': {
    template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
    props: ['type', 'text', 'size', 'icon', 'loading', 'disabled'],
    emits: ['click'],
  },
  'el-tag': {
    template: '<span class="el-tag"><slot /></span>',
    props: ['type', 'size', 'round', 'effect'],
  },
  'el-tooltip': {
    template: '<span class="el-tooltip"><slot /></span>',
    props: ['content', 'placement'],
  },
  'el-date-picker': {
    template: '<input class="el-date-picker" :value="modelValue" />',
    props: ['modelValue', 'type', 'valueFormat', 'placeholder', 'clearable', 'ariaLabel'],
  },
  'el-select': {
    template: '<select class="el-select"><slot /></select>',
    props: ['modelValue', 'placeholder', 'clearable'],
  },
  'el-option': {
    template: '<option :value="value">{{ label }}</option>',
    props: ['label', 'value'],
  },
  'el-input': {
    template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
    props: ['modelValue', 'placeholder', 'maxlength', 'prefixIcon', 'clearable'],
    emits: ['update:modelValue'],
  },
  'el-empty': {
    template: '<div class="el-empty">{{ description }}</div>',
    props: ['description', 'imageSize'],
  },
}

const FACTURES = [
  {
    id: 1,
    numero: 'LAB-2026-0001',
    patientPrenom: 'Awa',
    patientNom: 'Diallo',
    patientExterne: false,
    montant: 15000,
    montantPaye: 0,
    statut: 'en_attente',
    statutPaiement: 'non_paye',
    plannedDate: '2026-11-03',
    plannedHour: 9,
    examenLabel: 'Glycémie',
  },
  {
    id: 2,
    numero: 'LAB-2026-0002',
    externePrenom: 'Mamadou',
    externeNom: 'Barry',
    patientExterne: true,
    montant: 8000,
    montantPaye: 3000,
    statut: 'en_attente',
    statutPaiement: 'partiel',
    plannedDate: '2026-11-04',
    plannedHour: 10,
    examenLabel: 'Créatinine',
  },
  {
    id: 3,
    numero: 'LAB-2026-0003',
    externePrenom: 'Fatou',
    externeNom: 'Camara',
    patientExterne: true,
    montant: 0,
    montantPaye: 0,
    statut: 'en_attente',
    statutPaiement: 'non_paye',
    plannedDate: '2026-11-05',
    plannedHour: 11,
    examenLabel: 'NFS',
  },
  {
    id: 4,
    numero: 'LAB-2026-0004',
    patientPrenom: 'Ibrahima',
    patientNom: 'Sow',
    patientExterne: false,
    montant: 5000,
    montantPaye: 0,
    statut: 'annule',
    statutPaiement: 'non_paye',
    plannedDate: '2026-11-06',
    plannedHour: 12,
    examenLabel: 'Ionogramme',
  },
]

const nf = new Intl.NumberFormat('fr-FR')
const money = (value: number) => `${nf.format(value)} GNF`

function mountTab(canCashier = true) {
  return mount(LaboratoireFacturationTab, {
    props: { canCashier },
    global: {
      stubs,
      directives: { loading: {} },
    },
  })
}

function rows(wrapper: ReturnType<typeof mountTab>) {
  return wrapper.findAll('.el-table__row')
}

/** Colonne identifiée par son libellé : insérer une colonne ne casse plus les tests. */
function column(row: ReturnType<typeof rows>[number], label: string) {
  const found = row.findAll('.el-table-column').find(
    (node) => node.attributes('data-label') === label,
  )
  if (!found) throw new Error(`Colonne « ${label} » absente`)
  return found
}

function columnText(row: ReturnType<typeof rows>[number], label: string) {
  return column(row, label).text()
}

function actionButtons(row: ReturnType<typeof rows>[number]) {
  return column(row, 'Actions').findAll('button').map((button) => button.text().trim())
}

describe('LaboratoireFacturationTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'labo:worklist') return Promise.resolve(FACTURES)
      return Promise.resolve(null)
    })
  })

  it('charge la facturation laboratoire au montage avec la période du mois courant', async () => {
    mountTab()
    await flushPromises()

    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'labo:worklist',
      expect.objectContaining({
        dateFrom: expect.stringMatching(/^\d{4}-\d{2}-01$/),
        dateTo: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    )
  })

  it('rend les lignes non annulées, y compris celle à 0 GNF', async () => {
    const wrapper = mountTab()
    await flushPromises()

    expect(rows(wrapper)).toHaveLength(3)
    const text = wrapper.text()
    expect(text).toContain('LAB-2026-0001')
    expect(text).toContain('LAB-2026-0002')
    expect(text).toContain('LAB-2026-0003')
    expect(text).not.toContain('LAB-2026-0004')
    expect(text).toContain('Tarif à définir')
    expect(columnText(rows(wrapper)[2], 'Montant total avec remise (GNF)')).toContain('Tarif à définir')
  })

  it('n’affiche pas « Tarif à définir » sur une facture exonérée', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'labo:worklist') {
        return Promise.resolve([{
          id: 9,
          numero: 'LAB-2026-0009',
          patientPrenom: 'Exo',
          patientNom: 'Néré',
          patientExterne: false,
          montant: 0,
          montantPaye: 0,
          statut: 'en_attente',
          statutPaiement: 'exonere',
          plannedDate: '2026-11-07',
          plannedHour: 8,
          examenLabel: 'Glycémie',
        }])
      }
      return Promise.resolve(null)
    })

    const wrapper = mountTab()
    await flushPromises()

    expect(columnText(rows(wrapper)[0], 'Montant total avec remise (GNF)')).not.toContain('Tarif à définir')
  })

  it('affiche l’origine Dossier ou Externe pour chaque ligne', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const origines = rows(wrapper).map((row) => columnText(row, 'Origine').trim())
    expect(origines).toEqual(['Dossier', 'Externe', 'Externe'])
  })

  it('calcule la synthèse sur les seules lignes non annulées', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const values = wrapper.findAll('.summary-card__value').map((node) => node.text())
    expect(values).toEqual([
      money(23000),
      money(0),
      money(3000),
      money(20000),
      '2',
      money(0),
    ])
  })

  it('affiche Montant total, Remise et Montant total avec remise', async () => {
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'labo:worklist') {
        return Promise.resolve([{
          ...FACTURES[0],
          montant: 9000,
          montantBrut: 10000,
          remisePct: 10,
        }])
      }
      return Promise.resolve(null)
    })
    const wrapper = mountTab()
    await flushPromises()
    const row = rows(wrapper)[0]
    expect(columnText(row, 'Montant total (GNF)')).toContain(nf.format(10000))
    expect(columnText(row, 'Remise')).toContain('10 %')
    expect(columnText(row, 'Montant total avec remise (GNF)')).toContain(nf.format(9000))
    const values = wrapper.findAll('.summary-card__value').map((node) => node.text())
    expect(values).toEqual([
      money(9000),
      money(1000),
      money(0),
      money(9000),
      '1',
      money(0),
    ])
  })

  it('émet create au clic sur Nouvelle facture', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const create = wrapper.findAll('button').find((button) => button.text().trim() === 'Nouvelle facture')
    expect(create).toBeDefined()
    await create!.trigger('click')

    expect(wrapper.emitted('create')).toHaveLength(1)
  })

  it('émet modifier avec la ligne au clic sur Modifier', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const premiereLigne = rows(wrapper)[0]
    expect(actionButtons(premiereLigne)).toContain('Modifier')
    const modifier = premiereLigne.findAll('button').find((button) => button.text().trim() === 'Modifier')
    await modifier!.trigger('click')

    const emitted = wrapper.emitted('modifier')
    expect(emitted).toHaveLength(1)
    expect(emitted![0][0]).toEqual(FACTURES[0])
  })

  it('affiche Modifier sur un tarif à définir mais pas sur une ligne partiellement payée', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const [, partiel, tarifAdefinir] = rows(wrapper)
    expect(actionButtons(partiel)).not.toContain('Modifier')
    expect(actionButtons(tarifAdefinir)).toContain('Modifier')
  })

  it('élargit la période pour rendre visible une facture créée hors période', async () => {
    const wrapper = mountTab()
    await flushPromises()

    ;(wrapper.vm as unknown as { revealDate: (date: string) => void }).revealDate('2030-05-10')
    await flushPromises()

    const pickers = wrapper.findAll('.el-date-picker')
    expect((pickers[1].element as HTMLInputElement).value).toBe('2030-05-10')
    expect((pickers[0].element as HTMLInputElement).value <= '2030-05-10').toBe(true)
  })
})
