import { container, inject, singleton } from 'tsyringe'
import { type Kysely, sql } from 'kysely'
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { AppointmentService } from './appointment.service'
import { AppointmentEntity } from '../entities/appointment.entity'
import { AuditLogService } from './audit-log.service'
import type {
  AppointmentEmailConfig,
  AppointmentEmailConfigInput,
  AppointmentEmailPollResult,
  EmailAppointmentRequestDTO,
} from '../dto/appointment-email.dto'
import { notifyInternalAlert } from '../utils/notify-internal'

const SETTINGS_KEYS = {
  enabled: 'appointment_email_enabled',
  host: 'appointment_email_imap_host',
  port: 'appointment_email_imap_port',
  secure: 'appointment_email_imap_secure',
  user: 'appointment_email_imap_user',
  password: 'appointment_email_imap_password',
  folder: 'appointment_email_imap_folder',
  pollInterval: 'appointment_email_poll_interval_minutes',
  senderFilter: 'appointment_email_sender_filter',
  sourceMode: 'appointment_email_source_mode',
  subjectFilter: 'appointment_email_subject_filter',
  markRead: 'appointment_email_mark_read',
  lastPollAt: 'appointment_email_last_poll_at',
} as const

const DAY_MS = 24 * 60 * 60 * 1000

export interface ParsedAppointmentEmailInput {
  messageId?: string | null
  from?: string | null
  senderName?: string | null
  subject?: string | null
  text?: string | null
  html?: string | null
  receivedAt?: string | Date | null
}

export interface ExtractedAppointmentFields {
  name: string | null
  phone: string | null
  email: string | null
  date: string | null
  time: string | null
  motif: string | null
  textExcerpt: string
  missingFields: string[]
}

function parseBool(value: unknown): boolean {
  return value === true || value === 1 || ['1', 'true', 'yes', 'oui'].includes(String(value ?? '').toLowerCase())
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

function normalizeDigits(value: string): string {
  return String(value ?? '').replace(/\D+/g, '')
}

const FRENCH_MONTHS: Record<string, number> = {
  janvier: 1, janv: 1, fevrier: 2, 'février': 2, fev: 2, 'févr': 2,
  mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7,
  aout: 8, 'août': 8, septembre: 9, sept: 9, octobre: 10, oct: 10,
  novembre: 11, nov: 11, decembre: 12, 'décembre': 12, dec: 12,
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function extractDateFromText(text: string): string | null {
  const source = String(text ?? '')
  // Format ISO AAAA-MM-JJ
  for (const match of source.matchAll(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g)) {
    const iso = toIsoDate(Number(match[1]), Number(match[2]), Number(match[3]))
    if (iso) return iso
  }
  // Format FR JJ/MM/AAAA ou JJ-MM-AAAA
  for (const match of source.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/g)) {
    const iso = toIsoDate(Number(match[3]), Number(match[2]), Number(match[1]))
    if (iso) return iso
  }
  // Format texte : 15 janvier 2026
  const monthPattern = Object.keys(FRENCH_MONTHS)
    .sort((a, b) => b.length - a.length)
    .map(m => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  const textRe = new RegExp(`\\b(\\d{1,2})\\s+(${monthPattern})\\.?\\s+(20\\d{2})\\b`, 'i')
  const textMatch = source.match(textRe)
  if (textMatch) {
    const month = FRENCH_MONTHS[textMatch[2].toLowerCase()]
    if (month) {
      const iso = toIsoDate(Number(textMatch[3]), month, Number(textMatch[1]))
      if (iso) return iso
    }
  }
  return null
}

export function extractTimeFromText(text: string): string | null {
  const source = String(text ?? '')
  const labeled = source.match(/(?:^|[^a-zàâäéèêëîïôöùûüç])(?:heure|horaire|à|a)\s*:?\s*(\d{1,2})\s*(?:h+|:|heures?)\s*(\d{0,2})?/i)
  if (labeled) {
    const hour = Number(labeled[1])
    const minute = Number(labeled[2] || 0)
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    }
  }
  for (const match of source.matchAll(/\b([01]?\d|2[0-3])\s*(?::|h+)\s*([0-5]\d)\b/gi)) {
    return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`
  }
  return null
}

export function extractPhoneFromText(text: string): string | null {
  const source = String(text ?? '')
  const labeled = source.match(/(?:t[ée]l[ée]phone|t[ée]l|portable|mobile|phone|whatsapp)\s*[:-]?\s*(\+?[\d\s().-]{7,20}\d)/i)
  if (labeled) {
    const digits = normalizeDigits(labeled[1])
    if (digits.length >= 8 && digits.length <= 15) return labeled[1].trim()
  }
  for (const match of source.matchAll(/(?:\+?\d[\d\s().-]{6,18}\d)/g)) {
    const raw = match[0].trim()
    if (raw.includes("/")) continue
    const digits = normalizeDigits(raw)
    if (digits.length < 8 || digits.length > 15) continue
    // Exclure les dates collées sans séparateur (ex. 20260115) et longues suites
    if (/^20\d{6}$/.test(digits)) continue
    return raw
  }
  return null
}

export function parseAppointmentEmail(input: ParsedAppointmentEmailInput): ExtractedAppointmentFields {
  const bodyText = (input.text && input.text.trim())
    || (input.html ? stripHtml(input.html) : '')
  const source = bodyText || ''
  const sender = String(input.from ?? '').trim()

  let name: string | null = null
  const nameMatch = source.match(/(?:^|\n)\s*(?:nom(?:\s+et\s+pr[ée]noms?)?|nom\s+complet|full\s*name)\s*[:=-]\s*([^\n\r]+)/i)
  if (nameMatch?.[1]?.trim()) name = nameMatch[1].trim()
  if (!name && input.senderName?.trim() && !input.senderName.includes('@')) {
    name = input.senderName.trim()
  }

  const phone = extractPhoneFromText(source)
  const emailMatch = source.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)
  const email = emailMatch ? emailMatch[0] : (sender.includes('@') ? sender : null)
  const date = extractDateFromText(source)
  const time = extractTimeFromText(source)

  let motif: string | null = null
  const motifMatch = source.match(/(?:^|\n)\s*(?:motif|objet|raison|service|sp[ée]cialit[ée]|type\s+de\s+consultation)\s*[:=-]\s*([^\n\r]+)/i)
  if (motifMatch?.[1]?.trim()) motif = motifMatch[1].trim()
  if (!motif && input.subject) {
    motif = input.subject
      .replace(/^(?:demande\s+de\s+)?(?:rendez[- ]vous|rdv|formulaire\s+de\s+contact)\s*[-:–]?\s*/i, '')
      .trim() || input.subject.trim()
  }

  const missingFields: string[] = []
  if (!name) missingFields.push('nom')
  if (!phone && !email) missingFields.push('téléphone')
  if (!date) missingFields.push('date')
  if (!time) missingFields.push('heure')

  return {
    name,
    phone,
    email,
    date,
    time,
    motif,
    textExcerpt: source.slice(0, 4000),
    missingFields,
  }
}

function extractSenderIdentity(parsed: { from?: any }): { address: string; name: string } {
  const from = parsed.from
  if (!from) return { address: '', name: '' }
  const first = Array.isArray(from) ? from[0] : from?.value?.[0] ?? from
  return {
    address: String(first?.address ?? '').trim(),
    name: String(first?.name ?? '').trim(),
  }
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function matchesSubjectFilter(subject: string | null | undefined, filter: string): boolean {
  const tokens = String(filter ?? '').split(/[,;\n]/).map(t => normalizeText(t).trim()).filter(Boolean)
  if (tokens.length === 0) return true
  const normalized = normalizeText(subject)
  return tokens.some(token => normalized.includes(token))
}

function extractRecipientIdentity(parsed: { to?: any }): { address: string; name: string } {
  const to = parsed.to
  if (!to) return { address: '', name: '' }
  const rawList = Array.isArray(to)
    ? to
    : Array.isArray(to?.value)
      ? to.value
      : [to]
  for (const entry of rawList) {
    if (!entry) continue
    if (typeof entry === 'string') {
      const match = entry.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)
      if (match) return { address: match[0], name: '' }
    } else if (entry.address) {
      return { address: String(entry.address).trim(), name: String(entry.name ?? '').trim() }
    } else if (Array.isArray(entry.group)) {
      const found = extractRecipientIdentity({ to: entry.group })
      if (found.address) return found
    }
  }
  return { address: '', name: '' }
}

function matchesSenderFilter(fromAddress: string, fromName: string, filter: string): boolean {
  const tokens = String(filter ?? '').split(/[,;\n]/).map(token => token.trim().toLowerCase()).filter(Boolean)
  if (tokens.length === 0) return true
  const address = fromAddress.toLowerCase()
  const name = fromName.toLowerCase()
  return tokens.some(token => address === token || address.endsWith(`@${token}`) || address.includes(token) || name.includes(token))
}

function titleCaseWords(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

/**
 * Décompose un nom libre (« Nom et prénoms ») en civilité, prénom et nom.
 * Le dernier mot est considéré comme le nom de famille, le reste comme le prénom.
 * Si aucun nom n'est fourni, on dérive un nom lisible depuis l'adresse e-mail.
 */
export function splitPatientName(
  rawName: string | null | undefined,
  fallbackEmail?: string | null,
): { civilite: '' | 'M' | 'Mme' | 'Mlle'; prenom: string; nom: string } {
  let value = String(rawName ?? '').trim().replace(/\s+/g, ' ')
  let civilite: '' | 'M' | 'Mme' | 'Mlle' = ''
  const civMatch = value.match(/^(mme|mlle|m\.?|mr\.?)\s+/i)
  if (civMatch) {
    const token = civMatch[1].toLowerCase()
    civilite = token.startsWith('mme') ? 'Mme' : token.startsWith('mlle') ? 'Mlle' : 'M'
    value = value.slice(civMatch[0].length).trim()
  }
  value = value.replace(/[<>]/g, '').trim()
  if (!value && fallbackEmail) {
    const local = String(fallbackEmail).split('@')[0] ?? ''
    const cleaned = local.replace(/[._-]+/g, ' ').replace(/[^a-zA-ZÀ-ÿ\s]/g, '').trim()
    if (cleaned) value = titleCaseWords(cleaned)
  }
  if (!value) {
    return { civilite, prenom: 'Patient', nom: 'À identifier' }
  }
  const parts = value.split(' ').filter(Boolean)
  if (parts.length === 1) {
    return { civilite, prenom: parts[0], nom: '' }
  }
  return {
    civilite,
    prenom: parts.slice(0, -1).join(' '),
    nom: parts[parts.length - 1],
  }
}

@singleton()
export class AppointmentEmailService {
  public db: Kysely<DB>
  private polling = false
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    @inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource,
    @inject(AppointmentService) private appointmentService: AppointmentService,
  ) {
    this.db = datasource.getInstance()
  }

  // ─── Configuration ─────────────────────────────────────────────

  private async readSettings(): Promise<Record<string, string>> {
    const keys = Object.values(SETTINGS_KEYS)
    const res = await sql<{ key: string; value: string }>`
      SELECT key, value FROM app_settings WHERE key IN (${sql.join(keys)})
    `.execute(this.db)
    const map: Record<string, string> = {}
    for (const row of res.rows) map[row.key] = row.value
    return map
  }

  async getConfig(): Promise<AppointmentEmailConfig> {
    const settings = await this.readSettings()
    const rawPassword = settings[SETTINGS_KEYS.password] ?? ''
    const port = Number(settings[SETTINGS_KEYS.port] ?? 993)
    const interval = Number(settings[SETTINGS_KEYS.pollInterval] ?? 5)
    return {
      enabled: parseBool(settings[SETTINGS_KEYS.enabled]),
      host: settings[SETTINGS_KEYS.host] ?? '',
      port: Number.isFinite(port) && port > 0 ? port : 993,
      secure: parseBool(settings[SETTINGS_KEYS.secure] ?? '1'),
      user: settings[SETTINGS_KEYS.user] ?? '',
      password: '',
      hasPassword: rawPassword.length > 0,
      folder: settings[SETTINGS_KEYS.folder] || 'INBOX',
      pollIntervalMinutes: Number.isFinite(interval) && interval >= 1 ? Math.trunc(interval) : 5,
      senderFilter: settings[SETTINGS_KEYS.senderFilter] ?? '',
      sourceMode: settings[SETTINGS_KEYS.sourceMode] === 'sent' ? 'sent' : 'inbox',
      subjectFilter: settings[SETTINGS_KEYS.subjectFilter] ?? '',
      markRead: parseBool(settings[SETTINGS_KEYS.markRead]),
    }
  }

  async saveConfig(input: AppointmentEmailConfigInput): Promise<AppointmentEmailConfig> {
    const current = await this.getConfig()
    const host = input.host !== undefined ? String(input.host).trim() : current.host
    const port = input.port !== undefined ? Number(input.port) : current.port
    const interval = input.pollIntervalMinutes !== undefined
      ? Number(input.pollIntervalMinutes)
      : current.pollIntervalMinutes

    if (port < 1 || port > 65535 || !Number.isInteger(port)) {
      throw new Error('Port IMAP invalide (1 à 65535).')
    }
    if (interval < 1 || interval > 1440 || !Number.isInteger(interval)) {
      throw new Error('Intervalle de relevé invalide (1 à 1440 minutes).')
    }
    const enabled = input.enabled !== undefined ? Boolean(input.enabled) : current.enabled
    const user = input.user !== undefined ? String(input.user).trim() : current.user
    if (enabled && (!host || !user)) {
      throw new Error('Hôte et utilisateur IMAP requis pour activer la relève automatique.')
    }
    const sourceMode = input.sourceMode !== undefined
      ? (input.sourceMode === 'sent' ? 'sent' : 'inbox')
      : current.sourceMode
    if (input.sourceMode !== undefined && !['inbox', 'sent'].includes(String(input.sourceMode))) {
      throw new Error('Mode de source e-mail invalide (inbox ou sent).')
    }
    const subjectFilter = input.subjectFilter !== undefined ? String(input.subjectFilter).trim() : current.subjectFilter
    if (enabled && sourceMode === 'sent' && !subjectFilter) {
      throw new Error('Renseignez au moins un mot-clé d’objet (ex. rendez-vous) pour filtrer les messages envoyés.')
    }

    const entries: Array<[string, string]> = [
      [SETTINGS_KEYS.enabled, enabled ? '1' : '0'],
      [SETTINGS_KEYS.host, host],
      [SETTINGS_KEYS.port, String(port)],
      [SETTINGS_KEYS.secure, (input.secure !== undefined ? Boolean(input.secure) : current.secure) ? '1' : '0'],
      [SETTINGS_KEYS.user, user],
      [SETTINGS_KEYS.folder, (input.folder !== undefined ? String(input.folder).trim() : current.folder) || 'INBOX'],
      [SETTINGS_KEYS.pollInterval, String(interval)],
      [SETTINGS_KEYS.senderFilter, input.senderFilter !== undefined ? String(input.senderFilter).trim() : current.senderFilter],
      [SETTINGS_KEYS.sourceMode, sourceMode],
      [SETTINGS_KEYS.subjectFilter, subjectFilter],
      [SETTINGS_KEYS.markRead, (input.markRead !== undefined ? Boolean(input.markRead) : current.markRead) ? '1' : '0'],
    ]
    if (input.password !== undefined && String(input.password).length > 0) {
      entries.push([SETTINGS_KEYS.password, String(input.password)])
    }
    for (const [key, value] of entries) {
      await sql`
        INSERT INTO app_settings (key, value) VALUES (${key}, ${value})
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `.execute(this.db)
    }
    this.restartPolling().catch(() => undefined)
    return this.getConfig()
  }

  private async resolveConnectionConfig(override?: AppointmentEmailConfigInput): Promise<{
    host: string; port: number; secure: boolean; user: string; password: string; folder: string; markRead: boolean
    sourceMode: 'inbox' | 'sent'; subjectFilter: string
  }> {
    const settings = await this.readSettings()
    const storedPassword = settings[SETTINGS_KEYS.password] ?? ''
    const storedPort = Number(settings[SETTINGS_KEYS.port] ?? 993)
    const host = override?.host !== undefined ? String(override.host).trim() : (settings[SETTINGS_KEYS.host] ?? '')
    const port = override?.port !== undefined ? Number(override.port) : (Number.isFinite(storedPort) ? storedPort : 993)
    const secure = override?.secure !== undefined ? Boolean(override.secure) : parseBool(settings[SETTINGS_KEYS.secure] ?? '1')
    const user = override?.user !== undefined ? String(override.user).trim() : (settings[SETTINGS_KEYS.user] ?? '')
    const password = override?.password ? String(override.password) : storedPassword
    const folder = (override?.folder !== undefined ? String(override.folder).trim() : settings[SETTINGS_KEYS.folder]) || 'INBOX'
    const markRead = override?.markRead !== undefined ? Boolean(override.markRead) : parseBool(settings[SETTINGS_KEYS.markRead])
    const sourceMode: 'inbox' | 'sent' = (override?.sourceMode ?? settings[SETTINGS_KEYS.sourceMode]) === 'sent' ? 'sent' : 'inbox'
    const subjectFilter = (override?.subjectFilter !== undefined ? String(override.subjectFilter).trim() : (settings[SETTINGS_KEYS.subjectFilter] ?? ''))
    if (!host) throw new Error('Hôte IMAP manquant.')
    if (!user) throw new Error('Utilisateur IMAP manquant.')
    if (!password) throw new Error('Mot de passe IMAP manquant.')
    if (!Number.isFinite(port) || port < 1 || port > 65535) throw new Error('Port IMAP invalide.')
    return { host, port, secure, user, password, folder, markRead, sourceMode, subjectFilter }
  }

  private createClient(config: { host: string; port: number; secure: boolean; user: string; password: string }): ImapFlow {
    return new ImapFlow({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.password },
      logger: false,
      socketTimeout: 30000,
    } as any)
  }

  async testConnection(override?: AppointmentEmailConfigInput): Promise<{ success: true; message: string }> {
    const config = await this.resolveConnectionConfig(override)
    const client = this.createClient(config)
    try {
      await client.connect()
      return { success: true, message: 'Connexion IMAP réussie.' }
    } catch (error) {
      throw new Error(`Connexion IMAP impossible : ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      try { await client.logout() } catch { /* ignore */ }
    }
  }

  // ─── Ingestion ─────────────────────────────────────────────────

  /** Rapproche le patient par e-mail, téléphone (8 derniers chiffres) puis nom complet. */
  private async matchPatient(fields: ExtractedAppointmentFields): Promise<number | null> {
    const rows = await sql<{ id: number; nom: string | null; prenom: string | null; telephone: string | null; email: string | null }>`
      SELECT id, nom, prenom, telephone, email FROM patient
    `.execute(this.db)
    const patients = rows.rows
    if (fields.email) {
      const email = fields.email.toLowerCase()
      const byEmail = patients.find(p => (p.email ?? '').toLowerCase() === email)
      if (byEmail?.id != null) return Number(byEmail.id)
    }
    if (fields.phone) {
      const target = normalizeDigits(fields.phone)
      if (target.length >= 8) {
        const tail = target.slice(-8)
        const byPhone = patients.find((p) => {
          const stored = normalizeDigits(p.telephone ?? '')
          if (stored.length < 8) return false
          return stored === target || stored.slice(-8) === tail
        })
        if (byPhone?.id != null) return Number(byPhone.id)
      }
    }
    if (fields.name) {
      const full = fields.name.trim().toLowerCase().replace(/\s+/g, ' ')
      const byName = patients.filter((p) => {
        const direct = `${p.prenom ?? ''} ${p.nom ?? ''}`.trim().toLowerCase().replace(/\s+/g, ' ')
        const reverse = `${p.nom ?? ''} ${p.prenom ?? ''}`.trim().toLowerCase().replace(/\s+/g, ' ')
        return full.length > 2 && (direct === full || reverse === full)
      })
      if (byName.length === 1 && byName[0].id != null) return Number(byName[0].id)
    }
    return null
  }

  /** Crée une fiche patient minimale à partir des informations de l'e-mail. */
  private async createPatientFromEmail(fields: ExtractedAppointmentFields, fallbackFrom: string): Promise<number> {
    const fallbackEmail = fallbackFrom.includes('@') ? fallbackFrom : null
    const email = fields.email || fallbackEmail
    const { civilite, prenom, nom } = splitPatientName(fields.name, email)
    const telephone = fields.phone ? String(fields.phone).trim() : ''
    const nir = `AUTO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    const res = await this.db
      .insertInto('patient' as any)
      .values({
        civilite,
        nom,
        prenom,
        date_naissance: '',
        nir,
        telephone,
        email,
      } as any)
      .returning('id' as any)
      .executeTakeFirst()
    const id = Number((res as any)?.id ?? 0)
    if (!id) throw new Error('Échec de la création de la fiche patient.')
    return id
  }

  private async auditPatientCreation(patientId: number): Promise<void> {
    try {
      await container.resolve(AuditLogService).record({
        model: 'patients',
        resId: patientId,
        method: 'create',
        channel: 'appointments:email-ingest',
        actionLabel: 'Création automatique d’une fiche patient depuis un e-mail',
        status: 'success',
      })
    } catch { /* l'audit ne bloque jamais l'ingestion */ }
  }

  private async requestExists(messageId: string): Promise<boolean> {
    const res = await sql<{ id: number }>`
      SELECT id FROM email_appointment_requests WHERE message_id = ${messageId} LIMIT 1
    `.execute(this.db)
    return res.rows.length > 0
  }

  private async insertRequest(row: {
    messageId: string
    sender: string | null
    subject: string | null
    receivedAt: string | null
    rawExcerpt: string | null
    fields: ExtractedAppointmentFields
    matchedPatientId: number | null
    appointmentId: number | null
    status: EmailAppointmentRequestDTO['status']
    errorMessage?: string | null
  }): Promise<number> {
    const res = await this.db
      .insertInto('email_appointment_requests' as any)
      .values({
        message_id: row.messageId,
        sender: row.sender,
        subject: row.subject,
        received_at: row.receivedAt,
        raw_excerpt: row.rawExcerpt,
        extracted_name: row.fields.name,
        extracted_phone: row.fields.phone,
        extracted_email: row.fields.email,
        extracted_date: row.fields.date,
        extracted_time: row.fields.time,
        extracted_motif: row.fields.motif,
        matched_patient_id: row.matchedPatientId,
        appointment_id: row.appointmentId,
        status: row.status,
        error_message: row.errorMessage ?? null,
      } as any)
      .returning('id' as any)
      .executeTakeFirst()
    return Number((res as any)?.id ?? 0)
  }

  private async auditIngestion(resId: number | null, label: string, status: 'success' | 'error', errorMessage?: string): Promise<void> {
    try {
      await container.resolve(AuditLogService).record({
        model: 'appointments',
        resId,
        method: 'action',
        channel: 'appointments:email-ingest',
        actionLabel: label,
        status,
        errorMessage: errorMessage ?? null,
      })
    } catch { /* l'audit ne bloque jamais l'ingestion */ }
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10)
  }

  /**
   * Traite un e-mail déjà parsé (déduplication, filtrage expéditeur, extraction,
   * rapprochement patient, création du RDV « à confirmer »).
   * Exposé pour les tests et les connecteurs futurs (`AppointmentIngestionSource`).
   */
  async ingestParsedEmail(
    parsed: ParsedAppointmentEmailInput,
    options: { senderFilter?: string } = {},
  ): Promise<{ status: EmailAppointmentRequestDTO['status'] | 'duplicate'; appointmentId?: number; patientId?: number | null; patientCreated?: boolean; messageId: string }> {
    const messageId = (parsed.messageId || '').trim() || `generated:${Date.now()}:${Math.random().toString(36).slice(2)}`
    if (await this.requestExists(messageId)) {
      return { status: 'duplicate', messageId }
    }
    const from = String(parsed.from ?? '').trim()
    const senderName = String(parsed.senderName ?? '').trim()
    const aiFields = parseAppointmentEmail(parsed)
    const receivedAt = parsed.receivedAt
      ? (parsed.receivedAt instanceof Date ? parsed.receivedAt.toISOString() : new Date(parsed.receivedAt).toISOString())
      : new Date().toISOString()

    if (options.senderFilter && !matchesSenderFilter(from, senderName, options.senderFilter)) {
      await this.insertRequest({
        messageId,
        sender: from || null,
        subject: parsed.subject ?? null,
        receivedAt,
        rawExcerpt: aiFields.textExcerpt,
        fields: aiFields,
        matchedPatientId: null,
        appointmentId: null,
        status: 'ignored',
      })
      return { status: 'ignored', messageId }
    }

    let patientId = await this.matchPatient(aiFields)
    let patientCreated = false
    if (!patientId) {
      try {
        patientId = await this.createPatientFromEmail(aiFields, from)
        patientCreated = true
        await this.auditPatientCreation(patientId)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        await this.insertRequest({
          messageId,
          sender: from || null,
          subject: parsed.subject ?? null,
          receivedAt,
          rawExcerpt: aiFields.textExcerpt,
          fields: aiFields,
          matchedPatientId: null,
          appointmentId: null,
          status: 'pending_patient',
          errorMessage: `Création de la fiche patient impossible : ${message}`,
        })
        await this.auditIngestion(null, 'Demande de rendez-vous e-mail — patient à identifier', 'error', message)
        return { status: 'pending_patient', patientId: null, messageId }
      }
    }

    try {
      const date = aiFields.date || this.todayIso()
      const time = aiFields.time || '00:00'
      const conflict = await sql<{ id: number }>`
        SELECT id FROM appointment
        WHERE date = ${date} AND time = ${time} AND status != 'cancelled'
        LIMIT 1
      `.execute(this.db)

      const noteParts = [
        'Demande reçue par e-mail (formulaire de contact WordPress / site).',
        patientCreated ? 'Fiche patient créée automatiquement depuis l’e-mail — date de naissance et NIR à compléter dans le dossier patient.' : null,
        aiFields.name ? `Nom indiqué : ${aiFields.name}` : null,
        aiFields.phone ? `Téléphone : ${aiFields.phone}` : null,
        aiFields.email ? `E-mail : ${aiFields.email}` : null,
        aiFields.missingFields.length > 0 ? `Champs manquants : ${aiFields.missingFields.join(', ')} — date/heure à confirmer.` : null,
        conflict.rows.length > 0 ? '⚠ Conflit potentiel : un rendez-vous existe déjà à ce créneau.' : null,
        parsed.subject ? `Objet : ${parsed.subject}` : null,
        aiFields.textExcerpt ? `--- Message ---\n${aiFields.textExcerpt}` : null,
      ].filter(Boolean)
      const notes = noteParts.join('\n')

      const entity = new AppointmentEntity()
      entity.patient_id = patientId
      entity.date = date
      entity.time = time
      entity.motif = aiFields.motif || 'Demande de rendez-vous (site web)'
      entity.status = 'pending'
      entity.notes = notes
      const created = await this.appointmentService.create(entity)

      if (created.id != null) {
        await sql`
          UPDATE appointment
          SET external_source = 'wordpress_email',
              external_id = ${messageId},
              synced_at = ${new Date().toISOString()}
          WHERE id = ${created.id}
        `.execute(this.db)
      }

      const incomplete = aiFields.missingFields.length > 0 || conflict.rows.length > 0
      const status: EmailAppointmentRequestDTO['status'] = incomplete ? 'pending_confirmation' : 'created'
      await this.insertRequest({
        messageId,
        sender: from || null,
        subject: parsed.subject ?? null,
        receivedAt,
        rawExcerpt: aiFields.textExcerpt,
        fields: aiFields,
        matchedPatientId: patientId,
        appointmentId: created.id ?? null,
        status,
      })
      await this.auditIngestion(
        created.id ?? null,
        status === 'pending_confirmation'
          ? 'Création d’un rendez-vous depuis un e-mail (à confirmer)'
          : 'Création d’un rendez-vous depuis un e-mail',
        'success',
      )
      await notifyInternalAlert({
        title: 'Nouvelle demande de rendez-vous par e-mail',
        message: `${aiFields.name || 'Un patient'} — ${date} à ${time}${incomplete ? ' (à confirmer : informations incomplètes ou conflit)' : ''}${patientCreated ? ' — nouvelle fiche patient créée automatiquement.' : '.'}`,
        severity: incomplete ? 'warning' : 'info',
        targetRoles: ['SECRETAIRE', 'ADMIN'],
      })
      return { status, appointmentId: created.id, patientId, messageId, patientCreated }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await this.insertRequest({
        messageId,
        sender: from || null,
        subject: parsed.subject ?? null,
        receivedAt,
        rawExcerpt: aiFields.textExcerpt,
        fields: aiFields,
        matchedPatientId: patientId,
        appointmentId: null,
        status: 'error',
        errorMessage: message,
      })
      await this.auditIngestion(null, 'Échec de création d’un rendez-vous depuis un e-mail', 'error', message)
      return { status: 'error', patientId, messageId }
    }
  }

  /**
   * Relève la boîte IMAP et ingère les nouveaux messages.
   * @param manual - déclenchement manuel (ignore `enabled`).
   */
  async pollOnce(manual = false): Promise<AppointmentEmailPollResult> {
    const empty: AppointmentEmailPollResult = {
      fetched: 0, processed: 0, created: 0, pendingConfirmation: 0, pendingPatient: 0, ignored: 0, errors: 0,
    }
    if (this.polling) return { ...empty, skipped: true, message: 'Relève déjà en cours.' }

    const config = await this.getConfig()
    if (!manual && !config.enabled) return { ...empty, skipped: true, message: 'Relève automatique désactivée.' }
    if (!config.host || !config.user || !config.hasPassword) {
      return { ...empty, skipped: true, message: 'Configuration IMAP incomplète (hôte, utilisateur et mot de passe requis).' }
    }
    if (config.sourceMode === 'sent' && !config.subjectFilter.trim()) {
      return { ...empty, skipped: true, message: 'Mode « messages envoyés » : renseignez un filtre par objet avant de relever.' }
    }

    this.polling = true
    try {
      const connection = await this.resolveConnectionConfig()
      const client = this.createClient(connection)
      const result: AppointmentEmailPollResult = { ...empty }
      await client.connect()
      const lock = await client.getMailboxLock(connection.folder)
      try {
        const since = new Date(Date.now() - 14 * DAY_MS)
        const searchResult = await client.search({ since }, { uid: false })
        const sequenceNumbers = Array.isArray(searchResult) ? searchResult : []
        // Traiter les 50 messages les plus récents uniquement
        const targets = sequenceNumbers.slice(-50)
        result.fetched = targets.length

        for (const seq of targets) {
          try {
            const message = await client.fetchOne(String(seq), { source: true, uid: true })
            if (!message || !message.source) continue
            const parsed = await simpleParser(message.source as Buffer)
            const sender = extractSenderIdentity(parsed)
            const bodyText = parsed.text || (typeof parsed.html === 'string' ? stripHtml(parsed.html) : '')
            const subject = parsed.subject ?? null
            const isSentMode = connection.sourceMode === 'sent'
            if (connection.subjectFilter && !matchesSubjectFilter(subject, connection.subjectFilter)) {
              continue
            }
            let inputFrom = sender.address
            let inputSenderName = sender.name
            if (isSentMode) {
              // Messages envoyés par la clinique : le patient est le destinataire (« À »).
              const recipient = extractRecipientIdentity(parsed as any)
              if (!recipient.address) continue
              inputFrom = recipient.address
              inputSenderName = recipient.name
            }
            const outcome = await this.ingestParsedEmail(
              {
                messageId: parsed.messageId || (message.uid != null ? `imap:${connection.user}:${connection.folder}:${message.uid}` : null),
                from: inputFrom,
                senderName: inputSenderName,
                subject,
                text: bodyText,
                html: typeof parsed.html === 'string' ? parsed.html : null,
                receivedAt: parsed.date ?? null,
              },
              isSentMode ? {} : { senderFilter: config.senderFilter },
            )
            if (outcome.status === 'duplicate') continue
            result.processed += 1
            if (outcome.status === 'created') result.created += 1
            else if (outcome.status === 'pending_confirmation') result.pendingConfirmation += 1
            else if (outcome.status === 'pending_patient') result.pendingPatient += 1
            else if (outcome.status === 'ignored') result.ignored += 1
            else if (outcome.status === 'error') result.errors += 1
            if (connection.markRead && outcome.status !== 'error') {
              try { await client.messageFlagsAdd(String(seq), ['\\Seen']) } catch { /* ignore */ }
            }
          } catch (error) {
            result.errors += 1
            console.warn('[CDE][APPT-EMAIL] Message IMAP ignoré après erreur :', error instanceof Error ? error.message : String(error))
          }
        }
      } finally {
        lock.release()
      }
      try { await client.logout() } catch { /* ignore */ }
      await sql`
        INSERT INTO app_settings (key, value) VALUES (${SETTINGS_KEYS.lastPollAt}, ${new Date().toISOString()})
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `.execute(this.db)
      return result
    } finally {
      this.polling = false
    }
  }

  async listRequests(limit = 50): Promise<EmailAppointmentRequestDTO[]> {
    const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit || 50)))
    const res = await sql<any>`
      SELECT * FROM email_appointment_requests ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}
    `.execute(this.db)
    return res.rows.map((row) => ({
      id: Number(row.id),
      messageId: String(row.message_id),
      sender: row.sender ?? null,
      subject: row.subject ?? null,
      receivedAt: row.received_at ?? null,
      rawExcerpt: row.raw_excerpt ?? null,
      extractedName: row.extracted_name ?? null,
      extractedPhone: row.extracted_phone ?? null,
      extractedEmail: row.extracted_email ?? null,
      extractedDate: row.extracted_date ?? null,
      extractedTime: row.extracted_time ?? null,
      extractedMotif: row.extracted_motif ?? null,
      matchedPatientId: row.matched_patient_id == null ? null : Number(row.matched_patient_id),
      appointmentId: row.appointment_id == null ? null : Number(row.appointment_id),
      status: row.status,
      errorMessage: row.error_message ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
  }

  async getLastPollAt(): Promise<string | null> {
    const settings = await this.readSettings()
    return settings[SETTINGS_KEYS.lastPollAt] || null
  }

  // ─── Planification ─────────────────────────────────────────────

  async restartPolling(): Promise<void> {
    this.stopPolling()
    const config = await this.getConfig()
    if (!config.enabled || !config.host || !config.user || !config.hasPassword) return
    const intervalMs = Math.max(1, config.pollIntervalMinutes) * 60 * 1000
    this.timer = setInterval(() => {
      this.pollOnce().catch(error => {
        console.warn('[CDE][APPT-EMAIL] Relevé périodique échoué :', error instanceof Error ? error.message : String(error))
      })
    }, intervalMs)
    if (typeof this.timer === 'object' && this.timer && 'unref' in this.timer) {
      (this.timer as any).unref?.()
    }
  }

  stopPolling(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  startPolling(): Promise<void> {
    return this.restartPolling()
  }
}
