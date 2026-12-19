import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { container } from 'tsyringe'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import {
  AppointmentEmailService,
  extractDateFromText,
  extractPhoneFromText,
  extractTimeFromText,
  parseAppointmentEmail,
} from '../appointment-email.service'
import { AuditLogService } from '../audit-log.service'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await sql`
    CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)
  `.execute(db)
  await sql`
    CREATE TABLE patient (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nomin TEXT,
      civilite TEXT,
      nom TEXT,
      prenom TEXT,
      date_naissance TEXT,
      nir TEXT,
      telephone TEXT,
      email TEXT
    )
  `.execute(db)
  await sql`
    CREATE TABLE appointment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      motif TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      medecin_id INTEGER,
      service_id INTEGER,
      care_unit_id INTEGER,
      notes TEXT,
      external_source TEXT,
      external_id TEXT,
      synced_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `.execute(db)
  await sql`
    CREATE TABLE email_appointment_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT NOT NULL UNIQUE,
      sender TEXT,
      subject TEXT,
      received_at TEXT,
      raw_excerpt TEXT,
      extracted_name TEXT,
      extracted_phone TEXT,
      extracted_email TEXT,
      extracted_date TEXT,
      extracted_time TEXT,
      extracted_motif TEXT,
      matched_patient_id INTEGER,
      appointment_id INTEGER,
      status TEXT NOT NULL DEFAULT 'pending_patient',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)
  return db
}

describe('parseAppointmentEmail — extraction des demandes WordPress', () => {
  it('extrait nom, téléphone, e-mail, date, heure et motif', () => {
    const fields = parseAppointmentEmail({
      from: 'contact@clinique-site.com',
      senderName: 'Site Clinique',
      subject: 'Demande de rendez-vous — Consultation',
      text: [
        'Bonjour,',
        'Nom et prénoms : Aïssatou Diallo',
        'Téléphone : +224 620 12 34 56',
        'Email : aissatou.diallo@example.com',
        'Date souhaitée : 15/03/2026',
        'Heure : 10h30',
        'Motif : Consultation diabète',
      ].join('\n'),
    })
    expect(fields.name).toBe('Aïssatou Diallo')
    expect(fields.phone).toContain('620')
    expect(fields.email).toBe('aissatou.diallo@example.com')
    expect(fields.date).toBe('2026-03-15')
    expect(fields.time).toBe('10:30')
    expect(fields.motif).toBe('Consultation diabète')
    expect(fields.missingFields).toEqual([])
  })

  it('signale les champs manquants quand date/heure absentes', () => {
    const fields = parseAppointmentEmail({
      from: 'visiteur@example.com',
      senderName: 'Jean Test',
      subject: 'Rendez-vous',
      text: 'Bonjour, je souhaite un rendez-vous.',
    })
    expect(fields.name).toBe('Jean Test')
    expect(fields.missingFields).toEqual(['date', 'heure'])
    expect(fields.email).toBe('visiteur@example.com')
  })

  it('extrait les dates ISO, françaises et en toutes lettres', () => {
    expect(extractDateFromText('le 2026-02-28')).toBe('2026-02-28')
    expect(extractDateFromText('le 05/12/2025')).toBe('2025-12-05')
    expect(extractDateFromText('le 15 janvier 2026')).toBe('2026-01-15')
  })

  it('extrait les heures et téléphones', () => {
    expect(extractTimeFromText('à 9h')).toBe('09:00')
    expect(extractTimeFromText('heure : 14:45')).toBe('14:45')
    expect(extractPhoneFromText('Tél : 620-00-00-00')).toBe('620-00-00-00')
  })
})

describe('AppointmentEmailService — configuration et ingestion', () => {
  let db: Kysely<any>
  let service: AppointmentEmailService
  let createdAppointments: any[]
  const mockAudit = { record: vi.fn(async () => 'id') }

  const mockAppointmentService = {
    create: vi.fn(async (entity: any) => {
      const res = await db.insertInto('appointment').values({
        patient_id: entity.patient_id,
        date: entity.date,
        time: entity.time,
        motif: entity.motif,
        status: entity.status,
        notes: entity.notes,
      }).returningAll().executeTakeFirst()
      createdAppointments.push(res)
      return { ...res, id: res.id }
    }),
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(AuditLogService, mockAudit as unknown as AuditLogService)
    db = await createDb()
    createdAppointments = []
    service = new AppointmentEmailService(
      { getInstance: () => db } as any,
      mockAppointmentService as any,
    )
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
  })

  it('enregistre la config, masque le mot de passe et conserve l’ancien si vide', async () => {
    await service.saveConfig({
      enabled: true,
      host: 'imap.gmail.com',
      port: 993,
      secure: true,
      user: 'contact@clinique.com',
      password: 'secret-app',
      folder: 'INBOX',
      pollIntervalMinutes: 5,
      markRead: true,
    })
    let config = await service.getConfig()
    expect(config.host).toBe('imap.gmail.com')
    expect(config.password).toBe('')
    expect(config.hasPassword).toBe(true)
    expect(config.enabled).toBe(true)
    expect(config.markRead).toBe(true)

    // Sauvegarde sans mot de passe → conserve l'ancien
    await service.saveConfig({ senderFilter: 'contact@clinique.com' })
    config = await service.getConfig()
    expect(config.hasPassword).toBe(true)
    expect(config.senderFilter).toBe('contact@clinique.com')
  })

  it('valide le port, l’intervalle et les champs requis à l’activation', async () => {
    await expect(service.saveConfig({ port: 0 })).rejects.toThrow(/Port/)
    await expect(service.saveConfig({ pollIntervalMinutes: 0 })).rejects.toThrow(/Intervalle/)
    await expect(service.saveConfig({ enabled: true, host: '', user: '' })).rejects.toThrow(/Hôte et utilisateur/)
  })

  it('supporte le mode « messages envoyés » avec filtre d’objet obligatoire', async () => {
    await expect(service.saveConfig({
      enabled: true,
      host: 'imap.gmail.com',
      user: 'clinique@example.com',
      password: 'secret',
      sourceMode: 'sent',
      subjectFilter: '',
    })).rejects.toThrow(/mot-clé d’objet/)

    await service.saveConfig({
      enabled: true,
      host: 'imap.gmail.com',
      user: 'clinique@example.com',
      password: 'secret',
      sourceMode: 'sent',
      subjectFilter: 'rendez-vous, rdv',
      folder: 'Sent',
    })
    const config = await service.getConfig()
    expect(config.sourceMode).toBe('sent')
    expect(config.subjectFilter).toBe('rendez-vous, rdv')
    expect(config.folder).toBe('Sent')
  })

  it('rapproche le patient par e-mail destinataire en mode envoyé', async () => {
    await sql`INSERT INTO patient (nom, prenom, telephone, email) VALUES ('Diallo', 'Aïssatou', '620123456', 'aissatou@example.com')`.execute(db)
    const outcome = await service.ingestParsedEmail({
      messageId: '<sent-1@clinique>',
      from: 'aissatou@example.com',
      senderName: 'Aïssatou Diallo',
      subject: 'Confirmation de votre demande de rendez-vous',
      text: 'Bonjour Aïssatou, votre demande de rendez-vous a bien été reçue. Date souhaitée : 15/03/2026 à 10h30. Téléphone : 620123456.',
    })
    expect(outcome.status).toBe('created')
    expect(outcome.patientId).toBe(1)
    expect(createdAppointments[0].date).toBe('2026-03-15')
    expect(createdAppointments[0].time).toBe('10:30')
  })

  it('crée un rendez-vous « à confirmer » et rapproche le patient par téléphone', async () => {
    await sql`INSERT INTO patient (nom, prenom, telephone, email) VALUES ('Diallo', 'Aïssatou', '620123456', 'aissatou@example.com')`.execute(db)
    const outcome = await service.ingestParsedEmail({
      messageId: '<msg-1@site>',
      from: 'contact@clinique-site.com',
      subject: 'Demande de rendez-vous',
      text: 'Nom : Aïssatou Diallo\nTéléphone : +224 620 12 34 56\nDate : 15/03/2026\nHeure : 10h30\nMotif : Consultation diabète',
    })
    expect(outcome.status).toBe('created')
    expect(outcome.appointmentId).toBeDefined()
    expect(createdAppointments).toHaveLength(1)
    expect(createdAppointments[0].status).toBe('pending')
    expect(createdAppointments[0].date).toBe('2026-03-15')
    expect(createdAppointments[0].time).toBe('10:30')

    const appt = await sql<any>`SELECT external_source, external_id, synced_at FROM appointment WHERE id = ${outcome.appointmentId}`.execute(db)
    expect(appt.rows[0].external_source).toBe('wordpress_email')
    expect(appt.rows[0].external_id).toBe('<msg-1@site>')
    expect(appt.rows[0].synced_at).toBeTruthy()

    const requests = await service.listRequests()
    expect(requests[0].status).toBe('created')
    expect(requests[0].matchedPatientId).toBe(1)
    expect(requests[0].appointmentId).toBe(outcome.appointmentId)
    expect(mockAudit.record).toHaveBeenCalled()
  })

  it('déduplique par Message-ID', async () => {
    await sql`INSERT INTO patient (nom, prenom, telephone) VALUES ('Diallo', 'Aïssatou', '620123456')`.execute(db)
    const input = {
      messageId: '<same@site>',
      from: 'contact@clinique-site.com',
      subject: 'RDV',
      text: 'Nom : Aïssatou Diallo\nTéléphone : 620123456\nDate : 15/03/2026\nHeure : 10h00',
    }
    const first = await service.ingestParsedEmail(input)
    const second = await service.ingestParsedEmail(input)
    expect(first.status).toBe('created')
    expect(second.status).toBe('duplicate')
    const count = await sql<{ c: number }>`SELECT count(*) AS c FROM email_appointment_requests`.execute(db)
    expect(count.rows[0].c).toBe(1)
  })

  it('crée automatiquement la fiche patient et le RDV si aucun patient ne correspond', async () => {
    const outcome = await service.ingestParsedEmail({
      messageId: '<unknown@site>',
      from: 'inconnu@example.com',
      subject: 'RDV',
      text: 'Nom : Personne Inconnue\nTéléphone : 699999999\nDate : 20/04/2026\nHeure : 11h00',
    })
    expect(outcome.status).toBe('created')
    expect(outcome.patientCreated).toBe(true)
    expect(outcome.patientId).toBeTruthy()
    expect(createdAppointments).toHaveLength(1)
    expect(createdAppointments[0].patient_id).toBe(outcome.patientId)
    expect(createdAppointments[0].notes).toContain('Fiche patient créée automatiquement')

    const patient = await sql<any>`SELECT * FROM patient WHERE id = ${outcome.patientId}`.execute(db)
    expect(patient.rows).toHaveLength(1)
    expect(patient.rows[0].prenom).toBe('Personne')
    expect(patient.rows[0].nom).toBe('Inconnue')
    expect(patient.rows[0].telephone).toBe('699999999')
    expect(patient.rows[0].email).toBe('inconnu@example.com')
    expect(patient.rows[0].nir).toMatch(/^AUTO-/)
    expect(patient.rows[0].date_naissance).toBe('')

    const requests = await service.listRequests()
    expect(requests[0].status).toBe('created')
    expect(requests[0].matchedPatientId).toBe(outcome.patientId)

    // Un second message du même patient (même téléphone) réutilise la fiche créée
    const followUp = await service.ingestParsedEmail({
      messageId: '<unknown-2@site>',
      from: 'inconnu@example.com',
      subject: 'RDV',
      text: 'Nom : Personne Inconnue\nTéléphone : 699999999\nDate : 21/04/2026\nHeure : 09h00',
    })
    expect(followUp.status).toBe('created')
    expect(followUp.patientCreated).toBe(false)
    expect(followUp.patientId).toBe(outcome.patientId)
    const count = await sql<{ c: number }>`SELECT count(*) AS c FROM patient`.execute(db)
    expect(count.rows[0].c).toBe(1)
  })

  it('déduit une fiche patient lisible depuis l’adresse e-mail quand le nom est absent', async () => {
    const outcome = await service.ingestParsedEmail({
      messageId: '<noname@site>',
      from: 'aissatou.diallo@example.com',
      subject: 'RDV',
      text: 'Date : 20/04/2026\nHeure : 11h00',
    })
    expect(outcome.status).toBe('pending_confirmation')
    expect(outcome.patientCreated).toBe(true)
    const patient = await sql<any>`SELECT prenom, nom, email FROM patient WHERE id = ${outcome.patientId}`.execute(db)
    expect(patient.rows[0]).toMatchObject({ prenom: 'Aissatou', nom: 'Diallo', email: 'aissatou.diallo@example.com' })
  })

  it('applique le filtre expéditeur', async () => {
    const outcome = await service.ingestParsedEmail(
      {
        messageId: '<filtered@site>',
        from: 'spam@autre.com',
        subject: 'RDV',
        text: 'Téléphone : 620123456',
      },
      { senderFilter: 'contact@clinique.com' },
    )
    expect(outcome.status).toBe('ignored')
  })

  it('passe en pending_confirmation avec date/heure incomplètes et signale les conflits', async () => {
    await sql`INSERT INTO patient (nom, prenom, telephone) VALUES ('Diallo', 'Aïssatou', '620123456')`.execute(db)
    const first = await service.ingestParsedEmail({
      messageId: '<incomplete@site>',
      from: 'site@clinique.com',
      subject: 'Rendez-vous',
      text: 'Téléphone : 620123456\nMerci',
    })
    expect(first.status).toBe('pending_confirmation')
    expect(createdAppointments[0].notes).toContain('Champs manquants')

    await sql`INSERT INTO appointment (patient_id, date, time, status) VALUES (1, '2026-03-15', '10:30', 'pending')`.execute(db)
    const conflict = await service.ingestParsedEmail({
      messageId: '<conflict@site>',
      from: 'site@clinique.com',
      subject: 'Rendez-vous',
      text: 'Téléphone : 620123456\nDate : 15/03/2026\nHeure : 10h30',
    })
    expect(conflict.status).toBe('pending_confirmation')
    expect(createdAppointments.at(-1).notes).toContain('Conflit potentiel')
  })
})
