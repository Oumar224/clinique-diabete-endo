import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockHandle = vi.hoisted(() => vi.fn())
const mockAuthorize = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: mockHandle },
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

vi.mock('../../services/auth/authorization.service', () => ({
  authorize: mockAuthorize,
  AuthorizationService: class AuthorizationService {},
}))

import { container } from 'tsyringe'
import { AuditLogService } from '../../services/audit-log.service'
import { AuthorizationService } from '../../services/auth/authorization.service'
import { AuthorizationError } from '../../utils/authorization'
import { registerAuditLogHandlers } from '../audit-log.handler'

const mockService = {
  record: vi.fn(async () => 'audit-id'),
  list: vi.fn(),
  getById: vi.fn(),
  exportLogs: vi.fn(),
  purgeBefore: vi.fn(),
  purgeAll: vi.fn(),
  getRetentionDays: vi.fn(),
  setRetentionDays: vi.fn(),
  purgeByRetention: vi.fn(),
}

function handlerFor(channel: string): (params: any) => Promise<any> {
  const call = mockHandle.mock.calls.find((c: any[]) => c[0] === channel)
  if (!call) throw new Error(`${channel} not registered`)
  return (params: any) => call[1]({}, params)
}

describe('registerAuditLogHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(AuditLogService, mockService as unknown as AuditLogService)
    container.registerInstance(AuthorizationService, {
      resolveActor: vi.fn(async () => null),
    } as unknown as AuthorizationService)
    mockAuthorize.mockResolvedValue({ userId: 1, role: 'ADMIN', nom: 'Admin' })
  })

  it('enregistre les 6 canaux audit-logs', () => {
    registerAuditLogHandlers()
    expect(mockHandle.mock.calls.map((c: any[]) => c[0]).sort()).toEqual([
      'audit-logs:export',
      'audit-logs:get',
      'audit-logs:get-retention',
      'audit-logs:list',
      'audit-logs:purge',
      'audit-logs:set-retention',
    ])
  })

  it('exige le rôle ADMIN sur tous les canaux', async () => {
    mockAuthorize.mockRejectedValue(new AuthorizationError('rôle non autorisé'))
    registerAuditLogHandlers()
    for (const channel of [
      'audit-logs:list', 'audit-logs:get', 'audit-logs:export',
      'audit-logs:purge', 'audit-logs:get-retention', 'audit-logs:set-retention',
    ]) {
      const res = await handlerFor(channel)({})
      expect(res.success).toBe(false)
    }
    for (const call of mockAuthorize.mock.calls) {
      expect(call[1]).toEqual(['ADMIN'])
    }
  })

  it('list et get délèguent au service', async () => {
    mockService.list.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50 })
    mockService.getById.mockResolvedValue({ id: 'a1', lines: [] })
    registerAuditLogHandlers()

    expect(await handlerFor('audit-logs:list')({ page: 1 })).toEqual({
      success: true, data: { items: [], total: 0, page: 1, pageSize: 50 }, message: '',
    })
    expect(await handlerFor('audit-logs:get')({ id: 'a1' })).toEqual({
      success: true, data: { id: 'a1', lines: [] }, message: '',
    })
    expect(mockService.getById).toHaveBeenCalledWith('a1')
  })

  it('export accepte csv/xlsx et retourne fileName/contentBase64', async () => {
    mockService.exportLogs.mockResolvedValue({ success: true, fileName: 'j.csv', contentBase64: 'abc' })
    registerAuditLogHandlers()
    const res = await handlerFor('audit-logs:export')({ format: 'csv', model: 'patient' })
    expect(res).toMatchObject({ success: true, data: { success: true, fileName: 'j.csv', contentBase64: 'abc' } })
    expect(mockService.exportLogs).toHaveBeenCalledWith('csv', expect.objectContaining({ format: 'csv', model: 'patient' }))
  })

  it('purge avec date ou totale', async () => {
    mockService.purgeBefore.mockResolvedValue(3)
    mockService.purgeAll.mockResolvedValue(10)
    registerAuditLogHandlers()

    expect(await handlerFor('audit-logs:purge')({ before: '2026-01-01' })).toMatchObject({
      success: true, data: { success: true, deleted: 3 },
    })
    expect(mockService.purgeBefore).toHaveBeenCalledWith('2026-01-01')

    expect(await handlerFor('audit-logs:purge')({})).toMatchObject({
      success: true, data: { success: true, deleted: 10 },
    })
    expect(mockService.purgeAll).toHaveBeenCalled()
  })

  it('rétention : get et set', async () => {
    mockService.getRetentionDays.mockResolvedValue(7)
    mockService.setRetentionDays.mockResolvedValue(30)
    mockService.purgeByRetention.mockResolvedValue(0)
    registerAuditLogHandlers()

    expect(await handlerFor('audit-logs:get-retention')({})).toEqual({
      success: true, data: { days: 7 }, message: '',
    })
    expect(await handlerFor('audit-logs:set-retention')({ days: 30 })).toEqual({
      success: true, data: { success: true, days: 30 }, message: '',
    })
    expect(mockService.purgeByRetention).toHaveBeenCalled()
  })

  it('export/purge/set-retention sont journalisés, pas list/get/get-retention', async () => {
    mockService.list.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50 })
    mockService.getById.mockResolvedValue(null)
    mockService.getRetentionDays.mockResolvedValue(7)
    mockService.exportLogs.mockResolvedValue({ success: true, fileName: 'j.csv', contentBase64: '' })
    registerAuditLogHandlers()

    await handlerFor('audit-logs:list')({})
    await handlerFor('audit-logs:get')({ id: 'x' })
    await handlerFor('audit-logs:get-retention')({})
    expect(mockService.record).not.toHaveBeenCalled()

    await handlerFor('audit-logs:export')({ format: 'csv' })
    expect(mockService.record).toHaveBeenCalledTimes(1)
    expect(mockService.record).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'audit-logs:export',
      method: 'action',
      status: 'success',
    }))
  })
})
