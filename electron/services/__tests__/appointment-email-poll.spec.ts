import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { container } from 'tsyringe'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { up as up138 } from '../../migrations/138-create-internal-alerts'

const mockState = vi.hoisted(() => ({
  messages: [] as Array<{
    uid: number
    parsed: {
      messageId?: string
      from?: any
      to?: any
      subject?: string
      text?: string
      date?: Date
    }
  }>,
  connected: false,
  lockedFolder: '',
  lockReleased: false,
  flagged: [] as Array<{ seq: string; flags: string[] }>,
  loggedOut: false,
}))

vi.mock('imapflow', () => {
  class MockImapFlow {
    async connect() { mockState.connected = true }
    async getMailboxLock(folder: string) {
      mockState.lockedFolder = folder
      return { release: () => { mockState.lockReleased = true } }
    }
    async search() {
      return mockState.messages.map((_, index) => index + 1)
    }
    async fetchOne(seq: string) {
      const msg = mockState.messages[Number(seq) - 1]
      if (!msg) return false
      return { uid: msg.uid, source: Buffer.from(`msg-${msg.uid}`) }
    }
    async messageFlagsAdd(seq: string, flags: string[]) {
      mockState.flagged.push({ seq, flags })
      return true
    }
    async logout() { mockState.loggedOut = true }
  }
  return { ImapFlow: MockImapFlow }
})

vi.mock('mailparser', () => ({
  simpleParser: vi.fn(async (source: Buffer) => {
    const id = String(source.toString()).replace('msg-', '')
    const found = mockState.messages.find(m => String(m.uid) === id)
    if (!found) throw new Error('unknown mocked message')
    return found.parsed
  }),
}))

import { AppointmentEmailService } from '../appointment-email.service'
import { InternalAlertService } from '../internal-alert.service'
import { AuditLogService } from '../audit-log.service'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await sql`CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`.execute(db)
  await sql`CREATE TABLE patient (id INTEGER PRIMARY KEY, civilite TEXT, nom TEXT, prenom TEXT, date_naissance TEXT, nir TEXT, telephone TEXT, email TEXT)`.execute(db)
  await sql`
    CREATE TABLE appointment (
      id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER, date TEXT, time TEXT, motif TEXT,
      status TEXT DEFAULT 'pending', medecin_id INTEGER, service_id INTEGER, care_unit_id INTEGER,
      notes TEXT, external_source TEXT, external_id TEXT, synced_at TEXT,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )
  `.execute(db)
  await sql`
    CREATE TABLE email_appointment_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT, message_id TEXT UNIQUE, sender TEXT, subject TEXT,
      received_at TEXT, raw_excerpt TEXT, extracted_name TEXT, extracted_phone TEXT, extracted_email TEXT,
      extracted_date TEXT, extracted_time TEXT, extracted_motif TEXT, matched_patient_id INTEGER,
      appointment_id INTEGER, status TEXT, error_message TEXT,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )
  `.execute(db)
  await up138(db)
  return db
}

describe('AppointmentEmailService — relevé IMAP (pollOnce)', () => {
  let db: Kysely<any>
  let service: AppointmentEmailService
  const auditMock = { record: vi.fn(async () => 'audit-id') }
  const appointmentMock = {
    create: vi.fn(async (entity: any) => {
      const row = await db.insertInto('appointment').values({
        patient_id: entity.patient_id, date: entity.date, time: entity.time,
        motif: entity.motif, status: entity.status, notes: entity.notes,
      }).returningAll().executeTakeFirst()
      return { ...row, id: row.id }
    }),
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    mockState.messages = []
    mockState.connected = false
    mockState.lockedFolder = ''
    mockState.lockReleased = false
    mockState.flagged = []
    mockState.loggedOut = false
    container.clearInstances()
    container.registerInstance(AuditLogService, auditMock as unknown as AuditLogService)
    db = await createDb()
    await sql`INSERT INTO patient (id, nom, prenom, telephone, email) VALUES (7, 'Diallo', 'Aïssatou', '620123456', 'aissatou@example.com')`.execute(db)
    const datasource = { getInstance: () => db } as any
    container.registerInstance(InternalAlertService, new InternalAlertService(datasource))
    service = new AppointmentEmailService(datasource, appointmentMock as any)
  })

  afterEach(async () => {
    service.stopPolling()
    await db.destroy().catch(() => {})
  })

  it('mode envoyé : lit le dossier Sent, filtre l’objet et crée le RDV avec le destinataire comme patient', async () => {
    await service.saveConfig({
      enabled: true, host: 'imap.example.com', port: 993, secure: true,
      user: 'clinique@example.com', password: 'secret', folder: 'Sent',
      pollIntervalMinutes: 5, sourceMode: 'sent', subjectFilter: 'rendez-vous, rdv',
    })
    service.stopPolling()
    mockState.messages = [
      {
        uid: 1,
        parsed: {
          messageId: '<sent-rdv@clinique>',
          from: { value: [{ address: 'clinique@example.com', name: 'Clinique' }] },
          to: { value: [{ address: 'aissatou@example.com', name: 'Aïssatou Diallo' }] },
          subject: 'Confirmation de votre demande de rendez-vous',
          text: 'Bonjour, date souhaitée : 15/03/2026 à 10h30. Téléphone : 620123456. Merci.',
          date: new Date('2026-03-01T09:00:00Z'),
        },
      },
      {
        uid: 2,
        parsed: {
          messageId: '<sent-facture@clinique>',
          from: { value: [{ address: 'clinique@example.com', name: 'Clinique' }] },
          to: { value: [{ address: 'autre@example.com', name: 'Autre' }] },
          subject: 'Votre facture',
          text: 'Facture jointe.',
          date: new Date('2026-03-01T09:05:00Z'),
        },
      },
    ]

    const result = await service.pollOnce()
    expect(result.skipped).toBeFalsy()
    expect(result.fetched).toBe(2)
    expect(result.processed).toBe(1)
    expect(result.created).toBe(1)
    expect(result.ignored).toBe(0)
    expect(mockState.connected).toBe(true)
    expect(mockState.lockedFolder).toBe('Sent')
    expect(mockState.lockReleased).toBe(true)
    expect(mockState.loggedOut).toBe(true)

    const appts = await sql<any>`SELECT * FROM appointment`.execute(db)
    expect(appts.rows).toHaveLength(1)
    expect(appts.rows[0].date).toBe('2026-03-15')
    expect(appts.rows[0].time).toBe('10:30')
    expect(appts.rows[0].patient_id).toBe(7)

    // Notification interne automatique
    const alerts = await sql<any>`SELECT title, message, target_roles FROM internal_alert`.execute(db)
    expect(alerts.rows).toHaveLength(1)
    expect(alerts.rows[0].title).toBe('Nouvelle demande de rendez-vous par e-mail')
    expect(JSON.parse(alerts.rows[0].target_roles)).toEqual(['SECRETAIRE', 'ADMIN'])

    // Les messages non concernés ne créent ni demande ni erreur
    const requests = await sql<any>`SELECT message_id, status FROM email_appointment_requests`.execute(db)
    expect(requests.rows).toHaveLength(1)
    expect(requests.rows[0].message_id).toBe('<sent-rdv@clinique>')
  })

  it('mode envoyé : refuse un relevé sans filtre d’objet (même manuel)', async () => {
    // Simule une config historiquement en mode sent sans filtre (sans passer par saveConfig)
    await sql`INSERT INTO app_settings (key, value) VALUES
      ('appointment_email_enabled','1'), ('appointment_email_imap_host','imap.example.com'),
      ('appointment_email_imap_user','clinique@example.com'), ('appointment_email_imap_password','secret'),
      ('appointment_email_source_mode','sent'), ('appointment_email_subject_filter','')`.execute(db)
    const result = await service.pollOnce(true)
    expect(result.skipped).toBe(true)
    expect(result.message).toContain('filtre par objet')
    expect(mockState.connected).toBe(false)
  })

  it('mode reçu : applique le filtre expéditeur et marque les messages lus si demandé', async () => {
    await service.saveConfig({
      enabled: true, host: 'imap.example.com', port: 993, secure: true,
      user: 'clinique@example.com', password: 'secret', folder: 'INBOX',
      pollIntervalMinutes: 5, sourceMode: 'inbox', senderFilter: 'contact@site.com',
      subjectFilter: '', markRead: true,
    })
    service.stopPolling()
    mockState.messages = [
      {
        uid: 10,
        parsed: {
          messageId: '<inbox-site@site>',
          from: { value: [{ address: 'contact@site.com', name: 'Site' }] },
          subject: 'Demande de rendez-vous',
          text: 'Nom : Aïssatou Diallo\nTéléphone : 620123456\nDate : 20/04/2026\nHeure : 11h00',
          date: new Date('2026-04-01T09:00:00Z'),
        },
      },
      {
        uid: 11,
        parsed: {
          messageId: '<inbox-spam@spam>',
          from: { value: [{ address: 'spam@autre.com', name: 'Spam' }] },
          subject: 'Publicité',
          text: 'Achetez maintenant',
          date: new Date('2026-04-01T09:10:00Z'),
        },
      },
    ]

    const result = await service.pollOnce()
    expect(result.processed).toBe(2) // le message spam est enregistré en 'ignored'
    expect(result.created).toBe(1)
    expect(result.ignored).toBe(1)
    expect(mockState.flagged).toHaveLength(2)
    expect(mockState.flagged[0].flags).toEqual(['\\Seen'])
  })

  it('déduplique un message déjà traité lors d’un second relevé', async () => {
    await service.saveConfig({
      enabled: true, host: 'imap.example.com', user: 'clinique@example.com', password: 'secret',
      folder: 'INBOX', pollIntervalMinutes: 5, sourceMode: 'inbox',
    })
    service.stopPolling()
    mockState.messages = [
      {
        uid: 20,
        parsed: {
          messageId: '<dup@site>',
          from: { value: [{ address: 'contact@site.com', name: 'Site' }] },
          subject: 'RDV',
          text: 'Nom : Aïssatou Diallo\nTéléphone : 620123456\nDate : 20/04/2026\nHeure : 11h00',
        },
      },
    ]
    const first = await service.pollOnce()
    const second = await service.pollOnce()
    expect(first.created).toBe(1)
    expect(second.processed).toBe(0)
    expect(second.created).toBe(0)
    const count = await sql<{ c: number }>`SELECT count(*) AS c FROM appointment`.execute(db)
    expect(count.rows[0].c).toBe(1)
  })
})
