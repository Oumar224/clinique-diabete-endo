import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { DocumentDeliveryService } from '../document-delivery.service'
import { up as up139, down as down139 } from '../../migrations/139-create-document-deliveries'
import { up as up141, down as down141 } from '../../migrations/141-add-document-delivery-cc'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await sql`CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`.execute(db)
  await sql`CREATE TABLE patient (id INTEGER PRIMARY KEY, nom TEXT, prenom TEXT, telephone TEXT, email TEXT)`.execute(db)
  await up139(db)
  await up141(db)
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
    const [delivery] = await service.sendDocument(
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

    const [delivery] = await service.sendDocument({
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

  it('passe les copies (CC) à sendMail, filtre/déduplique et les persiste', async () => {
    const [delivery] = await service.sendDocument({
      documentId: 'doc-1',
      channel: 'email',
      cc: ['interne@cde.test', 'INTERNE@cde.test', '  ', 'externe@labo.test'],
      recipient: 'aissatou@example.com',
    })
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'aissatou@example.com',
      cc: ['interne@cde.test', 'externe@labo.test'],
    }))
    expect(delivery.cc).toBe('interne@cde.test, externe@labo.test')

    // Sans CC : colonne null et clé cc absente de l'appel sendMail
    const [simple] = await service.sendDocument({ documentId: 'doc-1', channel: 'email' })
    expect(simple.cc).toBeNull()
    expect(sendMail).toHaveBeenLastCalledWith(expect.not.objectContaining({ cc: expect.anything() }))
  })

  it('rejette les adresses CC invalides avec un message explicite avant tout envoi', async () => {
    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'email',
      cc: ['labo@hopital'],
      recipient: 'aissatou@example.com',
    })).rejects.toThrow(/Adresses en copie \(CC\) invalides : labo@hopital/)

    expect(sendMail).not.toHaveBeenCalled()
    const list = await service.listDeliveries('doc-1')
    expect(list).toHaveLength(0)
  })

  it('détecte les adresses invalides dans un élément de tableau CC multi-adresses', async () => {
    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'email',
      cc: ['interne@cde.test, labo@hopital'],
      recipient: 'aissatou@example.com',
    })).rejects.toThrow(/Adresses en copie \(CC\) invalides : labo@hopital/)
  })

  it('envoie le document WhatsApp à plusieurs numéros : média uploadé une fois, une ligne par numéro', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
      whatsappDefaultCountryCode: '224',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'media-1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-1' }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-2' }] }) })
    vi.stubGlobal('fetch', fetchMock)

    const deliveries = await service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '+224 620 12 34 56\n620987654\n+224 620 12 34 56',
      message: 'Voici votre ordonnance',
    })
    expect(deliveries).toHaveLength(2)
    expect(deliveries.every(d => d.status === 'sent')).toBe(true)
    expect(deliveries.map(d => d.recipient)).toEqual(['+224 620 12 34 56', '620987654'])
    expect(deliveries.map(d => d.providerMessageId)).toEqual(['wamid-1', 'wamid-2'])

    // Upload média une seule fois, puis un message par numéro (doublon dédupliqué)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[0][0]).toContain('/v20.0/123456789/media')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).to).toBe('224620123456')
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).to).toBe('224620987654')
  })

  it('record l’échec d’un numéro sans interrompre les autres (échec partiel)', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
      whatsappDefaultCountryCode: '224',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'media-1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-1' }] }) })
      .mockResolvedValueOnce({ ok: false, statusText: 'Bad Request', json: async () => ({ error: { message: 'numéro bloqué' } }) })
    vi.stubGlobal('fetch', fetchMock)

    const deliveries = await service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '+224 620 12 34 56, +224 620 99 88 77',
    })
    expect(deliveries).toHaveLength(2)
    const sent = deliveries.find(d => d.recipient === '+224 620 12 34 56')
    const failed = deliveries.find(d => d.recipient === '+224 620 99 88 77')
    expect(sent?.status).toBe('sent')
    expect(failed?.status).toBe('failed')
    expect(failed?.errorMessage).toContain('numéro bloqué')
  })

  it('échoue si aucun numéro WhatsApp n’est valide (avant tout envoi)', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
    })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '  ,  ;\n',
    })).rejects.toThrow(/Aucun numéro/)
    expect(fetchMock).not.toHaveBeenCalled()
    const list = await service.listDeliveries('doc-1')
    expect(list).toHaveLength(0)
  })

  it('jette une erreur si tous les numéros WhatsApp échouent et préserve l’erreur de chaque numéro', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'media-1' }) })
      .mockResolvedValueOnce({ ok: false, statusText: 'Bad Request', json: async () => ({ error: { message: 'quota dépassé' } }) })
      .mockResolvedValueOnce({ ok: false, statusText: 'Bad Request', json: async () => ({ error: { message: 'numéro invalide' } }) })
    vi.stubGlobal('fetch', fetchMock)

    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '620123456, 620987654',
    })).rejects.toThrow(/aucun destinataire/)
    const list = await service.listDeliveries('doc-1')
    expect(list).toHaveLength(2)
    expect(list.every(d => d.status === 'failed')).toBe(true)
    // L'erreur propre à chaque numéro est conservée (pas écrasée par le texte agrégé).
    const quotaRow = list.find(d => d.recipient === '620123456')
    const invalidRow = list.find(d => d.recipient === '620987654')
    expect(quotaRow?.errorMessage).toBe('Échec envoi WhatsApp : quota dépassé')
    expect(invalidRow?.errorMessage).toBe('Échec envoi WhatsApp : numéro invalide')
  })

  it('ne bascule pas une ligne déjà « sent » en échec si une mise à jour de statut échoue', async () => {
    await service.saveConfig({
      whatsappEnabled: true,
      whatsappPhoneNumberId: '123456789',
      whatsappAccessToken: 'token-meta',
      whatsappDefaultCountryCode: '224',
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'media-1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-1' }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ messages: [{ id: 'wamid-2' }] }) })
    vi.stubGlobal('fetch', fetchMock)

    // La mise à jour du 2e statut (« sent », wamid-2) échoue côté base.
    // sql.execute(db) passe par db.getExecutor().executeQuery(...) : on
    // intercepte à ce niveau. Objet plat délégué : Object.create casserait
    // les champs réellement privés (#plugins) de QueryExecutorBase.
    const realDb = service.db
    const realExecutor = realDb.getExecutor() as any
    const failingExecutor: any = {
      transformQuery: (node: unknown, queryId: unknown) => realExecutor.transformQuery(node, queryId),
      compileQuery: (node: unknown, queryId: unknown) => realExecutor.compileQuery(node, queryId),
      executeQuery: async (compiledQuery: any) => {
        if (
          /\bupdate\s+document_delivery\b/i.test(String(compiledQuery.sql))
          && Array.isArray(compiledQuery.parameters)
          && compiledQuery.parameters.includes('wamid-2')
        ) {
          throw new Error('base indisponible')
        }
        return realExecutor.executeQuery(compiledQuery)
      },
    }
    const failingDb: any = Object.create(realDb)
    failingDb.getExecutor = () => failingExecutor
    service.db = failingDb

    await expect(service.sendDocument({
      documentId: 'doc-1',
      channel: 'whatsapp',
      recipient: '620123456, 620987654',
    })).rejects.toThrow(/base indisponible/)

    service.db = realDb
    const list = await service.listDeliveries('doc-1')
    const sentRow = list.find(d => d.recipient === '620123456')
    const pendingRow = list.find(d => d.recipient === '620987654')
    // La ligne déjà « sent » n'est jamais repassée en échec.
    expect(sentRow?.status).toBe('sent')
    expect(sentRow?.providerMessageId).toBe('wamid-1')
    expect(pendingRow?.status).toBe('pending')
    expect(pendingRow?.errorMessage).toBeNull()
  })

  it('migration 141 ajoute la colonne cc et down la supprime', async () => {
    const columns = await sql<{ name: string }>`
      SELECT name FROM pragma_table_info('document_delivery')
    `.execute(db)
    expect(columns.rows.map(r => r.name)).toContain('cc')

    await down141(db)
    const after = await sql<{ name: string }>`
      SELECT name FROM pragma_table_info('document_delivery')
    `.execute(db)
    expect(after.rows.map(r => r.name)).not.toContain('cc')
  })

  it('migration 139 down supprime la table', async () => {
    await down139(db)
    const tables = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'document_delivery'
    `.execute(db)
    expect(tables.rows).toHaveLength(0)
  })
})
