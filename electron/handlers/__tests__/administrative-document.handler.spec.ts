import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockHandle = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: mockHandle },
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

vi.mock('../../services/auth/authorization.service', () => ({
  authorize: vi.fn(async () => ({ userId: 1, role: 'SECRETAIRE' })),
}))

import { container } from 'tsyringe'
import { AdministrativeDocumentService } from '../../services/administrative-document.service'
import { ExportService } from '../../services/export.service'
import { registerAdministrativeDocumentHandlers } from '../administrative-document.handler'

const mockService = {
  getTypes: vi.fn(),
  listDocuments: vi.fn(),
  getDocumentById: vi.fn(),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  signDocument: vi.fn(),
  deleteDocument: vi.fn(),
}
const mockExport = {
  previewAdministrativeDocumentHtml: vi.fn(),
  exportAdministrativeDocumentPdf: vi.fn(),
}

function handlerFor(channel: string): (params: any, actor?: any) => Promise<any> {
  const call = mockHandle.mock.calls.find((c: any[]) => c[0] === channel)
  if (!call) throw new Error(`${channel} not registered`)
  return (params: any) => call[1]({}, params)
}

describe('registerAdministrativeDocumentHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(AdministrativeDocumentService, mockService as unknown as AdministrativeDocumentService)
    container.registerInstance(ExportService, mockExport as unknown as ExportService)
  })

  it('registers all 9 administrative-documents channels', () => {
    registerAdministrativeDocumentHandlers()
    expect(mockHandle.mock.calls.map((c: any[]) => c[0]).sort()).toEqual([
      'administrative-documents:create',
      'administrative-documents:delete',
      'administrative-documents:export-pdf',
      'administrative-documents:get',
      'administrative-documents:list',
      'administrative-documents:list-types',
      'administrative-documents:preview',
      'administrative-documents:sign',
      'administrative-documents:update',
    ])
  })

  it('list-types, list and get delegate to the service', async () => {
    mockService.getTypes.mockResolvedValue([])
    mockService.listDocuments.mockResolvedValue([])
    mockService.getDocumentById.mockResolvedValue({ id: 'doc-1' })
    registerAdministrativeDocumentHandlers()

    expect(await handlerFor('administrative-documents:list-types')({})).toEqual({
      success: true, data: [], message: '',
    })
    expect(await handlerFor('administrative-documents:list')({})).toEqual({
      success: true, data: [], message: '',
    })
    expect(await handlerFor('administrative-documents:get')({ id: 'doc-1' })).toEqual({
      success: true, data: { id: 'doc-1' }, message: '',
    })
    expect(mockService.getDocumentById).toHaveBeenCalledWith('doc-1')
  })

  it('create forwards typeCode, subject, bodyHtml and createdBy', async () => {
    mockService.createDocument.mockResolvedValue({ id: 'doc-1' })
    registerAdministrativeDocumentHandlers()
    await handlerFor('administrative-documents:create')({
      typeCode: 'COURRIER',
      subject: 'Sujet',
      bodyHtml: '<p>Corps</p>',
      createdBy: 'user-1',
    })
    expect(mockService.createDocument).toHaveBeenCalledWith({
      typeCode: 'COURRIER',
      subject: 'Sujet',
      bodyHtml: '<p>Corps</p>',
      createdBy: 'user-1',
    })
  })

  it('update strips the id and forwards the patch', async () => {
    mockService.updateDocument.mockResolvedValue({ id: 'doc-1' })
    registerAdministrativeDocumentHandlers()
    await handlerFor('administrative-documents:update')({
      id: 'doc-1', subject: 'Nouveau sujet',
    })
    expect(mockService.updateDocument).toHaveBeenCalledWith('doc-1', { subject: 'Nouveau sujet' })
  })

  it('sign and delete delegate to the service', async () => {
    mockService.signDocument.mockResolvedValue({ id: 'doc-1' })
    mockService.deleteDocument.mockResolvedValue(undefined)
    registerAdministrativeDocumentHandlers()

    await handlerFor('administrative-documents:sign')({ id: 'doc-1', userId: 'user-1' })
    expect(mockService.signDocument).toHaveBeenCalledWith('doc-1', 'user-1')

    await handlerFor('administrative-documents:delete')({ id: 'doc-1' })
    expect(mockService.deleteDocument).toHaveBeenCalledWith('doc-1')
  })

  it('preview and export-pdf delegate to ExportService', async () => {
    mockExport.previewAdministrativeDocumentHtml.mockResolvedValue('<html></html>')
    mockExport.exportAdministrativeDocumentPdf.mockResolvedValue('/tmp/document.pdf')
    registerAdministrativeDocumentHandlers()

    expect(await handlerFor('administrative-documents:preview')({ docId: 'doc-1' })).toEqual({
      success: true, data: '<html></html>', message: '',
    })
    expect(await handlerFor('administrative-documents:export-pdf')({ docId: 'doc-1' })).toEqual({
      success: true, data: '/tmp/document.pdf', message: '',
    })
    expect(mockExport.previewAdministrativeDocumentHtml).toHaveBeenCalledWith('doc-1')
    expect(mockExport.exportAdministrativeDocumentPdf).toHaveBeenCalledWith('doc-1')
  })
})
