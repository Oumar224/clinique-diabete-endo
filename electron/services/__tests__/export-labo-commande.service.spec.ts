import 'reflect-metadata'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pdfState = vi.hoisted(() => ({ html: '', savedPath: '' }))

vi.mock('electron', async () => {
  const nodeFs = await import('node:fs')
  return {
    BrowserWindow: class {
      webContents: any

      constructor() {
        const callbacks = new Map<string, Array<() => void>>()
        this.webContents = {
          once: (event: string, cb: () => void) => {
            callbacks.set(event, [...(callbacks.get(event) ?? []), cb])
          },
          printToPDF: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4-mock')),
        }
        ;(this as any).loadFile = vi.fn(async (filePath: string) => {
          pdfState.html = nodeFs.readFileSync(filePath, 'utf8')
          setTimeout(() => callbacks.get('did-finish-load')?.forEach((cb) => cb()), 0)
        })
        ;(this as any).close = vi.fn()
      }
    },
    dialog: { showSaveDialog: vi.fn(async () => ({ canceled: false, filePath: pdfState.savedPath })) },
    app: { getPath: () => '/tmp' },
  }
})

import { dialog } from 'electron'
import type { AuthService } from '../auth.service'
import type { SettingsService } from '../settings.service'
import type { LogoService } from '../logo.service'
import type { PatientExportService } from '../patient-export.service'
import type { PatientService } from '../patient.service'
import type { ClinicalDocumentService } from '../clinical-document.service'
import type { PrescriptionService } from '../prescription.service'
import type { ExamRequestService } from '../exam-request.service'
import type { InvoiceService } from '../invoice.service'
import type { LaboratoireStockService } from '../laboratoire-stock.service'
import { ExportService } from '../export.service'
import { LaboCommandeLigneEntity } from '../../entities/laboratoire.entity'

const commandeLabo = {
  id: 9,
  numero: 'BCL-2026-0009',
  fournisseurNom: 'LaboFournisseur SARL',
  statut: 'envoyee' as const,
  dateCommande: '2026-11-20',
  dateLivraisonPrevue: '2026-11-28',
  notes: 'Livraison au magasin',
  montantTotal: 1_250_000,
  lignes: [
    {
      id: 1,
      articleId: 3,
      articleNom: 'Réactif Glucose',
      code: 'REA-012',
      categorie: 'reactif' as const,
      uniteStock: 'flacon',
      quantite: 25,
      quantiteRecue: 0,
      prixUnitaire: 50_000,
      montantLigne: 1_250_000,
    },
  ],
}

function buildService(mockLaboStock?: { getCommande: ReturnType<typeof vi.fn> }): ExportService {
  return new ExportService(
    {} as AuthService,
    { getHospitalInfo: vi.fn().mockResolvedValue({ name: 'Clinique CDE', city: 'Conakry' }) } as unknown as SettingsService,
    { getLogoBase64: vi.fn().mockResolvedValue(null) } as unknown as LogoService,
    {} as PatientExportService,
    {} as PatientService,
    {} as ClinicalDocumentService,
    {} as PrescriptionService,
    {} as ExamRequestService,
    {} as InvoiceService,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    mockLaboStock as unknown as LaboratoireStockService | undefined,
  )
}

describe('ExportService — bon de commande laboratoire', () => {
  let getCommande: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    pdfState.html = ''
    pdfState.savedPath = path.join(os.tmpdir(), 'cde-labo-bc-test.pdf')
    getCommande = vi.fn().mockResolvedValue(commandeLabo)
  })

  afterEach(() => {
    try {
      if (fs.existsSync(pdfState.savedPath)) fs.unlinkSync(pdfState.savedPath)
    } catch { /* nettoyage best-effort */ }
  })

  it('previewBonCommandeLaboHtml mappe code/article/catégorie/unité/quantité sans prix', async () => {
    const service = buildService({ getCommande })

    const html = await service.previewBonCommandeLaboHtml(9)

    expect(getCommande).toHaveBeenCalledWith(9)
    expect(html).toContain('BCL-2026-0009')
    expect(html).toContain('LaboFournisseur SARL')
    expect(html).toContain('Envoyée')
    expect(html).toContain('REA-012')
    expect(html).toContain('Réactif Glucose')
    expect(html).toContain('Réactif')
    expect(html).toContain('flacon')
    expect(html).toContain('25')
    expect(html).not.toMatch(/prix|montant|GNF/i)
    expect(html).not.toContain('1 250 000')
  })

  it('previewBonCommandeLaboHtml refuse un service absent', async () => {
    await expect(buildService().previewBonCommandeLaboHtml(9))
      .rejects.toThrow(/Service commandes laboratoire indisponible/)
  })

  it('exportBonCommandeLaboPdf imprime en paysage et enregistre le PDF', async () => {
    const service = buildService({ getCommande })

    const savedPath = await service.exportBonCommandeLaboPdf(9)

    expect(savedPath).toBe(pdfState.savedPath)
    expect(dialog.showSaveDialog).toHaveBeenCalledWith(expect.objectContaining({
      defaultPath: path.join('/tmp', 'bon-commande-labo-BCL-2026-0009.pdf'),
    }))
    expect(pdfState.html).toContain('<th>Code</th>')
    expect(pdfState.html).toContain('<th>Article</th>')
    expect(pdfState.html).toContain('size: A4 landscape')
  })
})

describe('LaboCommandeLigneEntity.toDto', () => {
  it('expose code et categorie sans supprimer les champs de prix du DTO métier', () => {
    const dto = LaboCommandeLigneEntity.toDto({
      id: 1,
      commande_id: 9,
      article_id: 3,
      article_nom: 'Réactif Glucose',
      unite_stock: 'flacon',
      article_code: 'REA-012',
      article_categorie: 'reactif',
      quantite: 25,
      quantite_recue: 0,
      prix_unitaire: 50_000,
    } as LaboCommandeLigneEntity)

    expect(dto.code).toBe('REA-012')
    expect(dto.categorie).toBe('reactif')
    expect(dto.articleNom).toBe('Réactif Glucose')
    expect(dto.uniteStock).toBe('flacon')
    expect(dto.quantite).toBe(25)
  })
})
