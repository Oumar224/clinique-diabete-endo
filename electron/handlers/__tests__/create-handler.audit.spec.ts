import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockHandle = vi.hoisted(() => vi.fn())
const mockAuthorize = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: mockHandle },
}))

vi.mock('../../services/auth/authorization.service', () => ({
  authorize: mockAuthorize,
  AuthorizationService: class AuthorizationService {},
}))

import { container } from 'tsyringe'
import { createHandler } from '../../utils/create-handler'
import { AuditLogService } from '../../services/audit-log.service'
import { AuthorizationService } from '../../services/auth/authorization.service'
import { AuthorizationError } from '../../utils/authorization'

const mockRecord = vi.fn()
const mockAuditService = { record: mockRecord }
const mockResolveActor = vi.fn()

function handlerFor(channel: string): (params: any) => Promise<any> {
  const call = mockHandle.mock.calls.find((c: any[]) => c[0] === channel)
  if (!call) throw new Error(`${channel} not registered`)
  return (params: any) => call[1]({}, params)
}

describe('createHandler — journal d’audit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(AuditLogService, mockAuditService as unknown as AuditLogService)
    container.registerInstance(AuthorizationService, {
      resolveActor: mockResolveActor,
    } as unknown as AuthorizationService)
    mockRecord.mockResolvedValue('id')
    mockResolveActor.mockResolvedValue(null)
    mockAuthorize.mockResolvedValue({ userId: 5, role: 'MEDECIN', email: 'm@x.c', nom: 'Martin' })
  })

  it('journalise une lecture avec succès', async () => {
    createHandler('patients:list', async () => [{ id: 1 }])
    const res = await handlerFor('patients:list')({})
    expect(res.success).toBe(true)
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      model: 'patients',
      method: 'read',
      channel: 'patients:list',
      status: 'success',
    }))
  })

  it('journalise une création avec diff et masquage médical', async () => {
    createHandler('patients:create', async () => ({ id: 42, nom: 'Doe', prenom: 'Jane' }))
    const res = await handlerFor('patients:create')({})
    expect(res.success).toBe(true)
    const input = mockRecord.mock.calls[0][0]
    expect(input.model).toBe('patients')
    expect(input.method).toBe('create')
    expect(input.resId).toBe('42')
    expect(input.lines.map((l: any) => l.field)).toEqual(expect.arrayContaining(['nom', 'prenom']))
  })

  it('ne journalise pas les lectures du journal d’audit', async () => {
    createHandler('audit-logs:list', async () => ({ items: [], total: 0 }))
    await handlerFor('audit-logs:list')({})
    expect(mockRecord).not.toHaveBeenCalled()
  })

  it('journalise export/purge d’audit comme actions', async () => {
    createHandler('audit-logs:purge', async () => ({ success: true, deleted: 2 }))
    await handlerFor('audit-logs:purge')({})
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      model: 'audit-logs',
      method: 'action',
      channel: 'audit-logs:purge',
    }))
  })

  it('enregistre un refus d’accès (denied) et renvoie l’échec', async () => {
    mockAuthorize.mockRejectedValue(new AuthorizationError('rôle non autorisé'))
    mockResolveActor.mockResolvedValue({ userId: 7, role: 'SECRETAIRE', nom: 'Sec' })
    createHandler('users:create', async () => ({ ok: true }), { roles: ['ADMIN'] })
    const res = await handlerFor('users:create')({})
    expect(res.success).toBe(false)
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      method: 'access_denied',
      status: 'denied',
      channel: 'users:create',
      actor: expect.objectContaining({ userId: 7, role: 'SECRETAIRE' }),
    }))
  })

  it('enregistre une erreur métier et renvoie l’échec', async () => {
    createHandler('patients:update', async () => { throw new Error('Patient introuvable') })
    const res = await handlerFor('patients:update')({ id: 99 })
    expect(res.success).toBe(false)
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      model: 'patients',
      method: 'write',
      resId: '99',
      status: 'error',
      errorMessage: 'Patient introuvable',
    }))
  })

  it('une panne du journal ne bloque pas l’opération métier', async () => {
    mockRecord.mockRejectedValue(new Error('disque plein'))
    createHandler('patients:list', async () => ['ok'])
    const res = await handlerFor('patients:list')({})
    expect(res.success).toBe(true)
    expect(res.data).toEqual(['ok'])
  })

  it('capture l’acteur après un login réussi', async () => {
    createHandler('auth:login', async () => ({
      token: 't',
      user: { id: 9, nom: 'Ndiaye', prenom: 'Awa', email: 'awa@x.c', role: 'ADMIN' },
    }))
    await handlerFor('auth:login')({ email: 'awa@x.c', password: 'secret' })
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      method: 'login',
      actor: expect.objectContaining({ userId: 9, nom: 'Ndiaye', prenom: 'Awa', role: 'ADMIN' }),
    }))
  })

  it('capture l’acteur avant un logout', async () => {
    mockResolveActor.mockResolvedValue({ userId: 4, role: 'MEDECIN', nom: 'Sow' })
    createHandler('auth:logout', async () => ({ success: true }))
    await handlerFor('auth:logout')({})
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      method: 'logout',
      actor: expect.objectContaining({ userId: 4, role: 'MEDECIN' }),
    }))
  })

  it('classe les méthodes depuis les canaux', async () => {
    createHandler('clinical-documents:update', async () => ({ id: 'd1' }))
    createHandler('clinical-documents:delete', async () => ({ success: true }))
    createHandler('encounters:sign', async () => ({ signed: true }))
    await handlerFor('clinical-documents:update')({ id: 'd1' })
    await handlerFor('clinical-documents:delete')({ id: 'd1' })
    await handlerFor('encounters:sign')({ id: 'e1' })

    const methods = mockRecord.mock.calls.map(c => c[0].method)
    expect(methods).toEqual(['write', 'unlink', 'action'])
  })
})
