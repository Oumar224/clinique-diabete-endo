import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

import { ExportService } from '../export.service'

const blankFormService = {
  getDocumentById: vi.fn(),
  getTemplate: vi.fn(),
}
const patientExportService = {
  enrich: vi.fn(),
}
const settingsService = {
  getHospitalInfo: vi.fn(),
}
const logoService = {
  getLogoBase64: vi.fn(),
}

describe('ExportService blank forms', () => {
  let service: ExportService

  beforeEach(() => {
    vi.resetAllMocks()
    settingsService.getHospitalInfo.mockResolvedValue({
      name: 'Clinique Diabète & Endocrinologie', address: 'Conakry', city: 'Conakry',
    })
    logoService.getLogoBase64.mockResolvedValue(null)
    patientExportService.enrich.mockResolvedValue({
      patient: { nom: 'DOE', prenom: 'John' },
      hospital: { name: 'Clinique Test', address: 'Tombolia, Rond Point T5', city: 'Conakry' },
      logo: null,
    })
    blankFormService.getDocumentById.mockResolvedValue({
      id: 'doc-1', templateId: 'tpl-1', formData: { nom: 'DOE' },
    })
    blankFormService.getTemplate.mockResolvedValue({
      id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
      category: 'lettre', formSchema: { sections: [] }, active: true,
      createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    })
    service = new ExportService(
      {} as any, settingsService as any, logoService as any,
      patientExportService as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, blankFormService as any,
    )
    vi.spyOn(service as any, 'generatePdf').mockResolvedValue(Buffer.from('%PDF-1.4'))
    vi.spyOn(service as any, 'saveFile').mockResolvedValue('/tmp/saved.pdf')
  })

  it('preview returns generated HTML', async () => {
    const html = await service.previewBlankFormHtml('doc-1')
    expect(html).toContain('<div class="inst-name">Clinique Test</div>')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
    expect(html).toContain('Clinique Test &gt;&gt; Conakry &gt;&gt; Tombolia, Rond Point T5')
    expect(html).not.toContain('Kegnekoo')
  })

  it('export saves a PDF named CDE-<code>-<patient>-<date>.pdf', async () => {
    const path = await service.exportBlankFormPdf('doc-1')
    expect(path).toBe('/tmp/saved.pdf')
    const saveCall = (service as any).saveFile.mock.calls[0]
    expect(saveCall[1]).toMatch(/^CDE-lettre-demande-avis-DOE-\d{8}\.pdf$/)
  })

  it('exports ordonnances in A4 portrait (no landscape)', async () => {
    blankFormService.getTemplate.mockResolvedValue({
      id: 'tpl-1', code: 'ordo-sortie', label: 'Ordonnance de sortie',
      category: 'ordonnance', formSchema: { sections: [] }, active: true,
      createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    })
    await service.exportBlankFormPdf('doc-1')
    const pdfCall = (service as any).generatePdf.mock.calls[0]
    expect(pdfCall[2]).toEqual({ pageSize: 'A4' })
    expect(pdfCall[2]?.landscape).not.toBe(true)
  })

  it('exports every category in A4 portrait (code prefix is irrelevant)', async () => {
    const categories = ['ordonnance', 'protocole', 'lettre', 'certificat', 'autre']
    for (const category of categories) {
      ;(service as any).generatePdf.mockClear()
      blankFormService.getTemplate.mockResolvedValue({
        id: 'tpl-1', code: `form-${category}`, label: `Formulaire ${category}`,
        category, formSchema: { sections: [] }, active: true,
        createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
      })
      await service.exportBlankFormPdf('doc-1')
      const pdfCall = (service as any).generatePdf.mock.calls[0]
      expect(pdfCall[2]).toEqual({ pageSize: 'A4' })
      expect(pdfCall[2]?.landscape).not.toBe(true)
    }
  })
})
