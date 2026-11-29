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
  authorize: vi.fn(async () => ({ userId: 1, role: 'MEDECIN' })),
}))

import { container } from 'tsyringe'
import { BlankFormService } from '../../services/blank-form.service'
import { ExportService } from '../../services/export.service'
import { registerBlankFormHandlers } from '../blank-form.handler'

const mockService = {
  listTemplates: vi.fn(),
  listAllTemplates: vi.fn(),
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  getTemplate: vi.fn(),
  listByPatient: vi.fn(),
  createBlankForm: vi.fn(),
  updateDocumentData: vi.fn(),
  signDocument: vi.fn(),
  deleteBlankForm: vi.fn(),
}
const mockExport = {
  previewBlankFormHtml: vi.fn(),
  exportBlankFormPdf: vi.fn(),
}

function handlerFor(channel: string): (params: any, actor?: any) => Promise<any> {
  const call = mockHandle.mock.calls.find((c: any[]) => c[0] === channel)
  if (!call) throw new Error(`${channel} not registered`)
  // createHandler registers ipcMain.handle(channel, (_event, params) => ...),
  // so invoke with the standard event placeholder followed by params.
  return (params: any) => call[1]({}, params)
}

describe('registerBlankFormHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(BlankFormService, mockService as unknown as BlankFormService)
    container.registerInstance(ExportService, mockExport as unknown as ExportService)
  })

  it('registers all 12 blank-forms channels', () => {
    registerBlankFormHandlers()
    expect(mockHandle.mock.calls.map((c: any[]) => c[0]).sort()).toEqual([
      'blank-forms:create', 'blank-forms:create-template', 'blank-forms:delete',
      'blank-forms:delete-template', 'blank-forms:export-pdf', 'blank-forms:list-all-templates',
      'blank-forms:list-by-patient', 'blank-forms:list-templates', 'blank-forms:preview',
      'blank-forms:sign', 'blank-forms:update-data', 'blank-forms:update-template',
    ])
  })

  it('create delegates to createBlankForm with patientId, templateId and formData', async () => {
    mockService.createBlankForm.mockResolvedValue({ id: 'doc-1' })
    registerBlankFormHandlers()
    await handlerFor('blank-forms:create')({
      patientId: '7', templateId: 'tpl-1', formData: { nom: 'Doe' },
    })
    expect(mockService.createBlankForm).toHaveBeenCalledWith('7', 'tpl-1', { nom: 'Doe' })
  })

  it('update-data and delete reject signed documents through the service', async () => {
    mockService.updateDocumentData.mockRejectedValue(new Error('Impossible de modifier un document signé'))
    mockService.deleteBlankForm.mockRejectedValue(new Error('Impossible de supprimer un document signé'))
    registerBlankFormHandlers()
    const update = handlerFor('blank-forms:update-data')
    const remove = handlerFor('blank-forms:delete')
    await expect(update({ id: 'doc-1', formData: {} }))
      .resolves.toEqual({ success: false, data: null, message: 'Impossible de modifier un document signé' })
    await expect(remove({ id: 'doc-1' }))
      .resolves.toEqual({ success: false, data: null, message: 'Impossible de supprimer un document signé' })
  })

  it('preview and export-pdf delegate to ExportService', async () => {
    mockExport.previewBlankFormHtml.mockResolvedValue('<html></html>')
    mockExport.exportBlankFormPdf.mockResolvedValue('/tmp/formulaire.pdf')
    registerBlankFormHandlers()
    expect(await handlerFor('blank-forms:preview')({ docId: 'doc-1' })).toEqual({
      success: true, data: '<html></html>', message: '',
    })
    expect(await handlerFor('blank-forms:export-pdf')({ docId: 'doc-1' })).toEqual({
      success: true, data: '/tmp/formulaire.pdf', message: '',
    })
    expect(mockExport.previewBlankFormHtml).toHaveBeenCalledWith('doc-1')
    expect(mockExport.exportBlankFormPdf).toHaveBeenCalledWith('doc-1')
  })
})
