// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLaboFactures } from '../useLaboFactures'
import type { LaboFactureComptable } from '../useLaboFactures'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

function facture(overrides: Partial<LaboFactureComptable> = {}): LaboFactureComptable {
  return {
    id: 1,
    numero: 'LAB-0001',
    date: '2026-11-20',
    patient: 'Aïssatou Diallo',
    patientExterne: false,
    montant: 25_000,
    montantPaye: 10_000,
    reste: 15_000,
    statutPaiement: 'partiel',
    examenLabel: 'Glycémie',
    statut: 'termine',
    ...overrides,
  }
}

describe('useLaboFactures', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
  })

  it('charge les factures via labo:factures en mode silencieux', async () => {
    const rows = [facture()]
    mockIpcInvoke.mockResolvedValue(rows)

    const { laboFactures, loading, error, fetchLaboFactures } = useLaboFactures()
    await fetchLaboFactures()

    expect(mockIpcInvoke).toHaveBeenCalledWith('labo:factures', {}, { silent: true })
    expect(laboFactures.value).toEqual(rows)
    expect(loading.value).toBe(false)
    expect(error.value).toBeNull()
  })

  it('transmet uniquement les filtres renseignés', async () => {
    mockIpcInvoke.mockResolvedValue([])

    const { fetchLaboFactures } = useLaboFactures()
    await fetchLaboFactures({ dateDebut: '2026-11-01', dateFin: '2026-11-30', search: '  diallo  ' })

    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'labo:factures',
      { dateDebut: '2026-11-01', dateFin: '2026-11-30', search: 'diallo' },
      { silent: true },
    )
  })

  it('ignore les filtres vides ou blancs', async () => {
    mockIpcInvoke.mockResolvedValue([])

    const { fetchLaboFactures } = useLaboFactures()
    await fetchLaboFactures({ dateDebut: '', dateFin: '', search: '   ' })

    expect(mockIpcInvoke).toHaveBeenCalledWith('labo:factures', {}, { silent: true })
  })

  it('remonte l’erreur et vide la liste en cas d’échec', async () => {
    mockIpcInvoke.mockRejectedValue(new Error('Accès refusé'))

    const { laboFactures, loading, error, fetchLaboFactures } = useLaboFactures()
    await fetchLaboFactures()

    expect(error.value).toBe('Accès refusé')
    expect(laboFactures.value).toEqual([])
    expect(loading.value).toBe(false)
  })
})
