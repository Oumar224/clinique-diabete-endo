import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { container } from 'tsyringe'
import { notifyInternalAlert } from '../notify-internal'
import { InternalAlertService } from '../../services/internal-alert.service'

describe('notifyInternalAlert', () => {
  const mockCreate = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(InternalAlertService, { create: mockCreate } as unknown as InternalAlertService)
  })

  it('crée une alerte système (acteur null) avec sévérité par défaut', async () => {
    mockCreate.mockResolvedValue({ id: 'a1' })
    await notifyInternalAlert({
      title: 'Document signé',
      message: 'CRH signé',
      targetRoles: ['MEDECIN'],
    })
    expect(mockCreate).toHaveBeenCalledWith(
      { title: 'Document signé', message: 'CRH signé', severity: 'info', targetRoles: ['MEDECIN'] },
      null,
    )
  })

  it('ne propage jamais une erreur de notification', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockCreate.mockRejectedValue(new Error('DB indisponible'))
    await expect(notifyInternalAlert({ title: 'T', message: 'M' })).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
