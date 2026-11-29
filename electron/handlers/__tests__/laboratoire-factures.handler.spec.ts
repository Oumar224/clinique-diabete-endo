import 'reflect-metadata'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockHandle = vi.hoisted(() => vi.fn())
const mockAuthorize = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: mockHandle },
}))

vi.mock('../../services/auth/authorization.service', () => ({
  authorize: mockAuthorize,
}))

import { container } from 'tsyringe'
import { LaboratoireService } from '../../services/laboratoire.service'
import { LABO_FACTURES_ROLES } from '../../utils/authorization'
import { registerLaboratoireHandlers } from '../laboratoire.handler'

const mockService = {
  listWorklist: vi.fn(),
  getDetail: vi.fn(),
  createDemande: vi.fn(),
  updateStatut: vi.fn(),
  updateMontant: vi.fn(),
  enregistrerPaiement: vi.fn(),
  listPaiements: vi.fn(),
  syntheseComptable: vi.fn(),
  listFacturesComptables: vi.fn(),
}

/** Récupère le gestionnaire enregistré pour un canal donné. */
function handlerFor(channel: string) {
  const call = mockHandle.mock.calls.find(([name]: [string]) => name === channel)
  if (!call) throw new Error(`Canal non enregistré : ${channel}`)
  return call[1] as (event: unknown, params: unknown) => Promise<unknown>
}

describe('registerLaboratoireHandlers — labo:factures', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthorize.mockResolvedValue({ userId: 1, role: 'ADMIN' })
    container.clearInstances()
    container.registerInstance(LaboratoireService, mockService as unknown as LaboratoireService)
    registerLaboratoireHandlers()
  })

  it('autorise ADMIN à consulter les factures laboratoire depuis la comptabilité', async () => {
    mockService.listFacturesComptables.mockResolvedValue([])

    await handlerFor('labo:factures')({}, { dateDebut: '2026-11-01' })

    expect(mockAuthorize).toHaveBeenCalledWith('labo:factures', LABO_FACTURES_ROLES)
    expect(LABO_FACTURES_ROLES).toContain('ADMIN')
    expect(LABO_FACTURES_ROLES).toContain('COMPTABLE')
  })

  it('transmet les filtres au service et retourne sa liste', async () => {
    const rows = [{ id: 2, patient: 'Oumar Diane', reste: 10_000 }]
    mockService.listFacturesComptables.mockResolvedValue(rows)

    const result = await handlerFor('labo:factures')({}, {
      dateDebut: '2026-11-01',
      dateFin: '2026-11-30',
      search: 'diane',
    })

    expect(mockService.listFacturesComptables).toHaveBeenCalledWith({
      dateDebut: '2026-11-01',
      dateFin: '2026-11-30',
      search: 'diane',
    })
    expect(result).toEqual({ success: true, data: rows, message: '' })
  })

  it('tolère l’absence de paramètres', async () => {
    mockService.listFacturesComptables.mockResolvedValue([])

    await handlerFor('labo:factures')({}, undefined)

    expect(mockService.listFacturesComptables).toHaveBeenCalledWith({})
  })
})
