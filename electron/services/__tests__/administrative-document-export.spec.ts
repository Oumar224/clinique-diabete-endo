import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

import { ExportService } from '../export.service'

const administrativeDocumentService = {
  getDocumentById: vi.fn(),
}
const settingsService = {
  getHospitalInfo: vi.fn(),
}
const logoService = {
  getLogoBase64: vi.fn(),
}

const baseDocument = {
  id: 'doc-1',
  documentNumber: 'DV-2026-0007',
  typeCode: 'COURRIER',
  typeLabel: 'Courrier',
  subject: 'Demande de devis pour fournitures',
  bodyHtml: '<p>Madame, Monsieur,</p><p><strong>Merci</strong> de bien vouloir nous répondre.</p>',
  status: 'draft' as const,
  signedAt: null as string | null,
  createdBy: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
}

describe('ExportService documents administratifs', () => {
  let service: ExportService

  beforeEach(() => {
    vi.resetAllMocks()
    settingsService.getHospitalInfo.mockResolvedValue({
      name: 'Clinique Administrative', address: 'Conakry', city: 'Conakry',
    })
    logoService.getLogoBase64.mockResolvedValue(null)
    administrativeDocumentService.getDocumentById.mockResolvedValue({ ...baseDocument })

    service = new ExportService(
      {} as any, settingsService as any, logoService as any,
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, administrativeDocumentService as any,
    )
    vi.spyOn(service as any, 'generatePdf').mockResolvedValue(Buffer.from('%PDF-1.4'))
    vi.spyOn(service as any, 'saveFile').mockResolvedValue('/tmp/document-administratif.pdf')
  })

  it('preview renders the subject, reference, hospital and rich body', async () => {
    const html = await service.previewAdministrativeDocumentHtml('doc-1')
    expect(html).toContain('Demande de devis pour fournitures')
    expect(html).toContain('DV-2026-0007')
    expect(html).toContain('Clinique Administrative')
    // Rich HTML is preserved (not escaped).
    expect(html).toContain('<strong>Merci</strong>')
    expect(html).toContain('<div class="adm-body">')
  })

  it('preview has no patient block', async () => {
    const html = await service.previewAdministrativeDocumentHtml('doc-1')
    expect(html).not.toContain('pat-name')
    expect(html).not.toContain('Né(e) le')
    expect(html).not.toContain('IPP')
  })

  it('preview shows the signature area only for signed documents', async () => {
    const draftHtml = await service.previewAdministrativeDocumentHtml('doc-1')
    expect(draftHtml).not.toContain('Signature et cachet')

    administrativeDocumentService.getDocumentById.mockResolvedValue({
      ...baseDocument,
      status: 'signed',
      signedAt: '2026-12-02T10:30:00.000Z',
    })
    const signedHtml = await service.previewAdministrativeDocumentHtml('doc-1')
    expect(signedHtml).toContain('Signature et cachet')
  })

  it('throws when the document does not exist', async () => {
    administrativeDocumentService.getDocumentById.mockResolvedValue(null)
    await expect(service.previewAdministrativeDocumentHtml('inconnu'))
      .rejects.toThrow('Document administratif introuvable')
  })

  it('export saves an A4 portrait PDF named after the document', async () => {
    const saved = await service.exportAdministrativeDocumentPdf('doc-1')
    expect(saved).toBe('/tmp/document-administratif.pdf')

    const pdfCall = (service as any).generatePdf.mock.calls[0]
    expect(pdfCall[1]).toBeUndefined()
    expect(pdfCall[2]).toEqual({ pageSize: 'A4' })

    const saveCall = (service as any).saveFile.mock.calls[0]
    expect(saveCall[1]).toBe('DV-2026-0007-demande-de-devis-pour-fournitures.pdf')
  })
})
