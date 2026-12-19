import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { DocumentDeliveryService } from '../document-delivery.service'
import { up as up139, down as down139 } from '../../migrations/139-create-document-deliveries'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await sql`CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`.execute(db)
  await sql`CREATE TABLE patient (id INTEGER PRIMARY KEY, nom TEXT, prenom TEXT, telephone TEXT, email TEXT)`.execute(db)
  await up139(db)
  return db
}

describe('DocumentDeliveryService', () => {
  let db: Kysely<any>
  let service: DocumentDeliveryService
  const sendMail = vi.fn()
  const mockExport = {
    generateClinicalDocumentPdfBuffer: vi.fn(async () => ({
      buffer: Buffer.from('%PDF-1.4 test'),
      fileName: 'compte-rendu.pdf',
      title: 'Compte rendu de consultation',
      patientId: 7,
    })),
  }
  const mockEmailConfig = {
    getTransporter: vi.fn(async () => ({ sendMail })),
    getConfig: vi.fn(async () => ({ sender_name: 'Clinique CDE', sender_email: 'contact@cde.test' })),
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    db = await createDb()
    await sql`INSERT INTO patient (id, nom, prenom, telephone, email) VALUES (7, 'Diallo', 'Aïssatou', '+224 620 12 34 56', 'aissatou@example.com')`.execute(db)
    sendMail.mockResolvedValue({ messageId: '<mail-1@cde>' })
    service = new DocumentDeliveryService(
      { getInstance: () => db } as any,
      mockExport as any,
      mockEmailConfig as any,
    )
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    vi.unstubAllGlobals()
  })

  it('enregistre la config WhatsApp, masque le jeton et le conserve si vide', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'EAAG-token',
      whatsappTemplateName: 'document_notification',
      whatsappTemplateLanguage: 'fr',
      whatsappDefaultCountryCode: '224',
    })
    let config = await service.getConfig()
    expect(config.whatsappEnabled).toBe(true)
    expect(config.whatsappAccessToken).toBe('')
    expect(config.hasWhatsappToken).toBe(true)
    expect(config.whatsappPhoneNumberId).toBe('123456789')

    await service.saveConfig({ whatsappTemplateName: 'autre_template' })
    config = await service.getConfig()
    expect(config.hasWhatsappToken).toBe(true)
    expect(config.whatsappTemplateName).toBe('autre_template')

    await expect(service.saveConfig({ whatsappEnabled: true, whatsappPhoneNumberId: '', whatsappAccessToken: undefined })).rejects.toThrow(/Identifiant/)
  })

  it('envoie par e-mail avec le PDF en pièce jointe et journalise l’envoi', async () => {
    const delivery = await service.sendDocument(
      { documentId: 'doc-1', channel: 'email', subject: 'Votre compte rendu' },
      { userId: 3, nom: 'Dr Test' },
    )
    expect(delivery.status).toBe('sent')
    expect(delivery.recipient).toBe('aissatou@example.com')
    expect(delivery.recipientName).toBe('Aïssatou Diallo')
    expect(delivery.providerMessageId).toBe('<mail-1@cde>')
    expect(delivery.attachmentName).toBe('compte-rendu.pdf')
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'aissatou@example.com',
      subject: 'Votre compte rendu',
      attachments: [expect.objectContaining({ filename: 'compte-rendu.pdf', contentType: 'application/pdf' })],
    }))
    const list = await service.listDeliveries('doc-1')
    expect(list).toHaveLength(1)
    expect(list[0].createdByName).toBe('Dr Test')
  })

  it('enregistre un échec si SMTP n’est pas configuré', async () => {
    mockEmailConfig.getTransporter.mockResolvedValueOnce(null as any)
    await expect(service.sendDocument({ documentId: 'doc-1', channel: 'email' })).rejects.toThrow(/SMTP/)
    const list = await service.listDeliveries('doc-1')
    expect(list[0].status).toBe('failed')
    expect(list[0].errorMessage).toContain('SMTP')
  })

  it('envoie via WhatsApp Meta Cloud API (upload média + message)', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
      whatsappDefaultCountryCode: '224',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'media-1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-1' }] }) })
    vi.stubGlobal('fetch', fetchMock)

    const delivery = await service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      message: 'Voici votre ordonnance',
    })
    expect(delivery.status).toBe('sent')
    expect(delivery.recipient).toBe('+224 620 12 34 56')
    expect(delivery.providerMessageId).toBe('wamid-1')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toContain('/v20.0/123456789/media')
    const msgCall = fetchMock.mock.calls[1]
    expect(msgCall[0]).toContain('/v20.0/123456789/messages')
    const body = JSON.parse(msgCall[1].body)
    expect(body.to).toBe('224620123456')
    expect(body.type).toBe('document')
    expect(body.document.id).toBe('media-1')
  })

  it('refuse le canal SMS (stub) et enregistre l’échec', async () => {
    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'sms',
      recipient: '620123456',
    })).rejects.toThrow(/SMS/)
    const list = await service.listDeliveries('doc-1')
    expect(list[0].status).toBe('failed')
  })

  it('migration 139 down supprime la table', async () => {
    await down139(db)
    const tables = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'document_delivery'
    `.execute(db)
    expect(tables.rows).toHaveLength(0)
  })
})
