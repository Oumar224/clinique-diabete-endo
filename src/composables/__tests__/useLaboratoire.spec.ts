// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLaboratoire } from '../useLaboratoire'

// ─── Mock ipcInvoke ────────────────────────────────────────────────
const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

/**
 * `useLaboratoire` conserve des refs au niveau du module : on les remet à zéro
 * entre chaque test pour éviter toute fuite d'état.
 */
function resetLaboratoire() {
  const labo = useLaboratoire()
  labo.demandes.value = []
  labo.facturation.value = []
  labo.error.value = null
  labo.loading.value = false
  labo.facturationLoading.value = false
  return labo
}

describe('useLaboratoire', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
    resetLaboratoire()
  })

  describe('updateMontant', () => {
    it('enregistre le montant via labo:montant en mode silencieux et retourne le DTO', async () => {
      const dto = { id: 12, montant: 7500, statutPaiement: 'non_paye' as const }
      mockIpcInvoke.mockResolvedValue(dto)
      const labo = useLaboratoire()
      labo.error.value = 'ancienne erreur'

      const result = await labo.updateMontant(12, 7500)

      expect(mockIpcInvoke).toHaveBeenCalledWith(
        'labo:montant',
        { id: 12, montant: 7500 },
        { silent: true },
      )
      expect(result).toEqual(dto)
      expect(labo.error.value).toBeNull()
    })

    it('retourne null et renseigne error en cas de rejet IPC', async () => {
      mockIpcInvoke.mockRejectedValue(new Error('Montant refusé'))
      const labo = useLaboratoire()

      const result = await labo.updateMontant(12, -1)

      expect(result).toBeNull()
      expect(labo.error.value).toBe('Montant refusé')
    })
  })

  describe('fetchFacturation', () => {
    it('ne transmet que les filtres définis à labo:worklist', async () => {
      mockIpcInvoke.mockResolvedValue([{ id: 1, montant: 15000 }])
      const labo = useLaboratoire()

      await labo.fetchFacturation({ dateFrom: '2026-01-01', dateTo: '2026-01-31' })

      expect(mockIpcInvoke).toHaveBeenCalledWith('labo:worklist', {
        dateFrom: '2026-01-01',
        dateTo: '2026-01-31',
      })
      expect(labo.facturation.value).toHaveLength(1)
    })

    it('omet les clés non définies (dateTo absent)', async () => {
      mockIpcInvoke.mockResolvedValue([])
      const labo = useLaboratoire()

      await labo.fetchFacturation({ dateFrom: '2026-01-01' })

      expect(mockIpcInvoke).toHaveBeenLastCalledWith('labo:worklist', {
        dateFrom: '2026-01-01',
      })
    })
  })
})
