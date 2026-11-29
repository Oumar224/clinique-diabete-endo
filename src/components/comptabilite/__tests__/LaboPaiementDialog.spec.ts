// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import type { LaboFactureComptable } from '@/composables/useLaboFactures'
import LaboPaiementDialog from '../LaboPaiementDialog.vue'
import { elementPlusStubs } from './elementPlusStubs'

const { mockEncaisser, mockSaving, mockElMessage } = vi.hoisted(() => ({
  mockEncaisser: vi.fn(),
  mockSaving: { value: false },
  mockElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

vi.mock('element-plus', () => ({
  ElMessage: mockElMessage,
}))

vi.mock('@/composables/useLaboratoireComptabilite', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/composables/useLaboratoireComptabilite')>()
  return {
    ...actual,
    useLaboratoireComptabilite: () => ({
      encaisser: mockEncaisser,
      saving: mockSaving,
    }),
  }
})

const FACTURE: LaboFactureComptable = {
  id: 12,
  numero: 'LAB-0042',
  date: '2026-11-20',
  patient: 'Aïssatou Diallo',
  patientExterne: false,
  montant: 40_000,
  montantPaye: 15_000,
  reste: 25_000,
  statutPaiement: 'partiel',
  examenLabel: 'Glycémie',
  statut: 'termine',
}

type DialogVm = {
  open: (facture: LaboFactureComptable) => void
}

function mountDialog() {
  return mount(LaboPaiementDialog, {
    global: { stubs: elementPlusStubs, directives: { loading: {} } },
  })
}

async function openDialog(wrapper: ReturnType<typeof mountDialog>, facture = FACTURE) {
  const vm = wrapper.vm as unknown as DialogVm
  vm.open(facture)
  await flushPromises()
}

describe('LaboPaiementDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSaving.value = false
    mockEncaisser.mockResolvedValue(undefined)
  })

  it('affiche le récapitulatif et borne la saisie au reste à encaisser', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper)

    expect(wrapper.text()).toContain('LAB-0042')
    expect(wrapper.text()).toContain('Aïssatou Diallo')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('Reste : 25 000 GNF')

    const input = wrapper.findComponent({ name: 'ElInputNumber' })
    expect(input.exists()).toBe(true)
    expect(input.props('max')).toBe(25_000)
  })

  it('signale un patient externe par un badge', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper, { ...FACTURE, patientExterne: true })

    expect(wrapper.find('.labo-paiement__externe').text()).toBe('Externe')
  })

  it('transmet l’encaissement et émet « paid »', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper)

    const montant = wrapper.findComponent({ name: 'ElInputNumber' })
    await montant.vm.$emit('update:modelValue', 10_000)

    const bouton = wrapper
      .findAllComponents({ name: 'ElButton' })
      .find((b) => b.text().includes('Enregistrer'))
    await bouton!.trigger('click')
    await flushPromises()

    expect(mockEncaisser).toHaveBeenCalledWith({
      id: 12,
      montant: 10_000,
      modePaiement: 'espece',
      datePaiement: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      reference: undefined,
    })
    expect(wrapper.emitted('paid')).toHaveLength(1)
    expect(mockElMessage.success).toHaveBeenCalled()
  })

  it('refuse un montant supérieur au reste sans appeler le backend', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper)

    const montant = wrapper.findComponent({ name: 'ElInputNumber' })
    await montant.vm.$emit('update:modelValue', 30_000)

    const bouton = wrapper
      .findAllComponents({ name: 'ElButton' })
      .find((b) => b.text().includes('Enregistrer'))
    await bouton!.trigger('click')
    await flushPromises()

    expect(mockEncaisser).not.toHaveBeenCalled()
    expect(wrapper.find('.el-form-item__error').text().replace(/\s/g, ' ')).toContain('25 000 GNF')
    expect(wrapper.emitted('paid')).toBeUndefined()
  })

  it('refuse un montant nul', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper)

    const montant = wrapper.findComponent({ name: 'ElInputNumber' })
    await montant.vm.$emit('update:modelValue', 0)

    const bouton = wrapper
      .findAllComponents({ name: 'ElButton' })
      .find((b) => b.text().includes('Enregistrer'))
    await bouton!.trigger('click')
    await flushPromises()

    expect(mockEncaisser).not.toHaveBeenCalled()
    expect(wrapper.find('.el-form-item__error').text()).toContain('strictement positif')
  })

  it('affiche l’erreur backend quand l’encaissement est refusé', async () => {
    mockEncaisser.mockRejectedValue(new Error('Montant supérieur au reste'))
    const wrapper = mountDialog()
    await openDialog(wrapper)

    const bouton = wrapper
      .findAllComponents({ name: 'ElButton' })
      .find((b) => b.text().includes('Enregistrer'))
    await bouton!.trigger('click')
    await flushPromises()

    expect(mockElMessage.error).toHaveBeenCalledWith('Montant supérieur au reste')
    expect(wrapper.emitted('paid')).toBeUndefined()
  })
})
