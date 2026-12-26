import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import { type Kysely, sql } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { ExportService } from './export.service'
import { EmailConfigService } from './email/email-config.service'
import type {
  DocumentDeliveryChannel,
  DocumentDeliveryConfig,
  DocumentDeliveryConfigInput,
  DocumentDeliveryDTO,
  DocumentDeliveryStatus,
  SendDocumentParams,
} from '../dto/document-delivery.dto'

const KEYS = {
  enabled: 'whatsapp_enabled',
  phoneNumberId: 'whatsapp_phone_number_id',
  token: 'whatsapp_access_token',
  templateName: 'whatsapp_template_name',
  templateLanguage: 'whatsapp_template_language',
  apiVersion: 'whatsapp_api_version',
  defaultCountryCode: 'whatsapp_default_country_code',
  smsEnabled: 'sms_enabled',
} as const

function parseBool(value: unknown): boolean {
  return value === true || value === 1 || ['1', 'true', 'yes', 'oui'].includes(String(value ?? '').toLowerCase())
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function normalizePhone(raw: string, defaultCountryCode: string): string {
  let digits = String(raw ?? '').replace(/\D+/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  const cc = String(defaultCountryCode ?? '').replace(/\D+/g, '')
  if (cc && digits.length <= 10 && !digits.startsWith(cc)) digits = `${cc}${digits}`
  return digits
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Analyse une liste d'adresses e-mail (chaîne séparée par «, » «; » ou
 * retours à la ligne, ou tableau dont chaque élément peut lui-même contenir
 * plusieurs adresses) : trim, vide ignoré, validation basique,
 * déduplication insensible à la casse. Les adresses invalides (non vides)
 * sont renvoyées à part pour ne pas être rejetées silencieusement.
 */
function splitEmailList(raw: string | Array<string | null | undefined> | null | undefined): { valid: string[]; invalid: string[] } {
  const parts = Array.isArray(raw)
    ? raw.flatMap(part => String(part ?? '').split(/[,;\n]+/))
    : String(raw ?? '').split(/[,;\n]+/)
  const seen = new Set<string>()
  const valid: string[] = []
  const invalid: string[] = []
  for (const part of parts) {
    const value = String(part ?? '').trim()
    if (!value) continue
    if (!EMAIL_RE.test(value)) {
      if (!invalid.includes(value)) invalid.push(value)
      continue
    }
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    valid.push(value)
  }
  return { valid, invalid }
}

/** Sépare une chaîne de numéros WhatsApp (virgules, « ; » ou retours à la ligne). */
function splitPhoneList(raw: string): string[] {
  return String(raw ?? '').split(/[,;\n]+/).map(value => value.trim()).filter(Boolean)
}

/** Abstraction commune des canaux de diffusion (Email, WhatsApp, SMS). */
export interface DeliveryChannelAdapter {
  readonly channel: DocumentDeliveryChannel
  send(payload: {
    recipient: string
    subject: string
    message: string
    fileName: string
    title: string
    buffer: Buffer
  }): Promise<{ providerMessageId: string | null }>
}

function toDto(row: any): DocumentDeliveryDTO {
  return {
    id: String(row.id),
    documentId: String(row.document_id),
    documentTitle: row.document_title ?? null,
    patientId: row.patient_id == null ? null : Number(row.patient_id),
    channel: row.channel,
    recipient: String(row.recipient),
    cc: row.cc ?? null,
    recipientName: row.recipient_name ?? null,
    subject: row.subject ?? null,
    message: row.message ?? null,
    attachmentName: row.attachment_name ?? null,
    status: row.status as DocumentDeliveryStatus,
    providerMessageId: row.provider_message_id ?? null,
    errorMessage: row.error_message ?? null,
    createdBy: row.created_by == null ? null : Number(row.created_by),
    createdByName: row.created_by_name ?? null,
    createdAt: String(row.created_at),
    sentAt: row.sent_at ?? null,
  }
}

@singleton()
export class DocumentDeliveryService {
  public db: Kysely<DB>

  constructor(
    @inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource,
    @inject(ExportService) private exportService: ExportService,
    @inject(EmailConfigService) private emailConfigService: EmailConfigService,
  ) {
    this.db = datasource.getInstance()
  }

  // ─── Configuration WhatsApp / SMS ──────────────────────────────

  private async readSettings(): Promise<Record<string, string>> {
    const keys = Object.values(KEYS)
    const res = await sql<{ key: string; value: string }>`
      SELECT key, value FROM app_settings WHERE key IN (${sql.join(keys)})
    `.execute(this.db)
    const map: Record<string, string> = {}
    for (const row of res.rows) map[row.key] = row.value
    return map
  }

  async getConfig(): Promise<DocumentDeliveryConfig> {
    const settings = await this.readSettings()
    const token = settings[KEYS.token] ?? ''
    return {
      whatsappEnabled: parseBool(settings[KEYS.enabled]),
      whatsappPhoneNumberId: settings[KEYS.phoneNumberId] ?? '',
      whatsappAccessToken: '',
      hasWhatsappToken: token.length > 0,
      whatsappTemplateName: settings[KEYS.templateName] ?? '',
      whatsappTemplateLanguage: settings[KEYS.templateLanguage] || 'fr',
      whatsappApiVersion: settings[KEYS.apiVersion] || 'v20.0',
      whatsappDefaultCountryCode: settings[KEYS.defaultCountryCode] ?? '',
      smsEnabled: parseBool(settings[KEYS.smsEnabled]),
    }
  }

  async saveConfig(input: DocumentDeliveryConfigInput): Promise<DocumentDeliveryConfig> {
    const current = await this.getConfig()
    const enabled = input.whatsappEnabled !== undefined ? Boolean(input.whatsappEnabled) : current.whatsappEnabled
    const phoneNumberId = input.whatsappPhoneNumberId !== undefined
      ? String(input.whatsappPhoneNumberId).trim()
      : current.whatsappPhoneNumberId
    const hasToken = Boolean(input.whatsappAccessToken && String(input.whatsappAccessToken).length > 0) || current.hasWhatsappToken
    if (enabled && (!phoneNumberId || !hasToken)) {
      throw new Error('Identifiant de numéro de téléphone et jeton d’accès WhatsApp requis pour activer le canal.')
    }

    const entries: Array<[string, string]> = [
      [KEYS.enabled, enabled ? '1' : '0'],
      [KEYS.phoneNumberId, phoneNumberId],
      [KEYS.templateName, input.whatsappTemplateName !== undefined ? String(input.whatsappTemplateName).trim() : current.whatsappTemplateName],
      [KEYS.templateLanguage, (input.whatsappTemplateLanguage !== undefined ? String(input.whatsappTemplateLanguage).trim() : current.whatsappTemplateLanguage) || 'fr'],
      [KEYS.apiVersion, (input.whatsappApiVersion !== undefined ? String(input.whatsappApiVersion).trim() : current.whatsappApiVersion) || 'v20.0'],
      [KEYS.defaultCountryCode, input.whatsappDefaultCountryCode !== undefined ? String(input.whatsappDefaultCountryCode).replace(/\D+/g, '') : current.whatsappDefaultCountryCode],
      [KEYS.smsEnabled, (input.smsEnabled !== undefined ? Boolean(input.smsEnabled) : current.smsEnabled) ? '1' : '0'],
    ]
    if (input.whatsappAccessToken && String(input.whatsappAccessToken).length > 0) {
      entries.push([KEYS.token, String(input.whatsappAccessToken)])
    }
    for (const [key, value] of entries) {
      await sql`
        INSERT INTO app_settings (key, value) VALUES (${key}, ${value})
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `.execute(this.db)
    }
    return this.getConfig()
  }

  // ─── Envoi ─────────────────────────────────────────────────────

  private async sendEmail(payload: {
    recipient: string; cc?: string[]; subject: string; message: string; fileName: string; buffer: Buffer
  }): Promise<{ providerMessageId: string | null }> {
    const transporter = await this.emailConfigService.getTransporter()
    if (!transporter) throw new Error('Configuration SMTP manquante : configurez l’envoi d’e-mails dans Paramètres → Système.')
    const config = await this.emailConfigService.getConfig()
    const from = config
      ? `"${config.sender_name || 'Clinique'}" <${config.sender_email}>`
      : undefined
    const info = await transporter.sendMail({
      from,
      to: payload.recipient,
      cc: payload.cc && payload.cc.length > 0 ? payload.cc : undefined,
      subject: payload.subject,
      html: `<p>${escapeHtml(payload.message).replace(/\n/g, '<br>')}</p>`,
      attachments: [{ filename: payload.fileName, content: payload.buffer, contentType: 'application/pdf' }],
    })
    return { providerMessageId: info?.messageId ?? null }
  }

  /**
   * Envoie le média puis un message par numéro ; renvoie un résultat
   * (succès ou erreur) par numéro. Le fan-out par numéro est isolé ici :
   * un numéro en échec n'interrompt pas les autres, seuls les échecs globaux
   * (configuration, upload média…) lèvent une exception.
   */
  private async sendWhatsApp(payload: {
    recipients: Array<{ recipient: string; to: string }>
    config: DocumentDeliveryConfig
    message: string
    fileName: string
    buffer: Buffer
  }): Promise<Array<{ recipient: string; providerMessageId: string | null; error: string | null }>> {
    const config = payload.config
    if (!config.whatsappEnabled) throw new Error('Canal WhatsApp désactivé (Paramètres → Diffusion).')
    const settings = await this.readSettings()
    const token = settings[KEYS.token] ?? ''
    if (!config.whatsappPhoneNumberId || !token) {
      throw new Error('Configuration WhatsApp Cloud API incomplète.')
    }
    if (payload.recipients.length === 0) throw new Error('Aucun numéro WhatsApp valide.')

    const version = config.whatsappApiVersion || 'v20.0'
    const baseUrl = `https://graph.facebook.com/${version}/${config.whatsappPhoneNumberId}`

    // 1. Upload du PDF comme média WhatsApp (une seule fois pour tous les numéros)
    const form = new FormData()
    form.append('messaging_product', 'whatsapp')
    form.append('file', new Blob([new Uint8Array(payload.buffer)], { type: 'application/pdf' }), payload.fileName)
    const uploadRes = await fetch(`${baseUrl}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    const uploadJson: any = await uploadRes.json().catch(() => ({}))
    if (!uploadRes.ok || !uploadJson?.id) {
      throw new Error(`Échec upload média WhatsApp : ${uploadJson?.error?.message || uploadRes.statusText || 'erreur inconnue'}`)
    }
    const mediaId = String(uploadJson.id)

    // 2. Un message par numéro ; l'échec d'un numéro n'interrompt pas les autres
    const outcomes: Array<{ recipient: string; providerMessageId: string | null; error: string | null }> = []
    for (const target of payload.recipients) {
      try {
        const body: any = config.whatsappTemplateName
          ? {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: target.to,
              type: 'template',
              template: {
                name: config.whatsappTemplateName,
                language: { code: config.whatsappTemplateLanguage || 'fr' },
                components: [
                  { type: 'header', parameters: [{ type: 'document', document: { id: mediaId, filename: payload.fileName } }] },
                  { type: 'body', parameters: [{ type: 'text', text: payload.message || 'Votre document est disponible.' }] },
                ],
              },
            }
          : {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: target.to,
              type: 'document',
              document: { id: mediaId, filename: payload.fileName, caption: payload.message || undefined },
            }
        const sendRes = await fetch(`${baseUrl}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })
        const sendJson: any = await sendRes.json().catch(() => ({}))
        if (!sendRes.ok) {
          throw new Error(`Échec envoi WhatsApp : ${sendJson?.error?.message || sendRes.statusText || 'erreur inconnue'}`)
        }
        outcomes.push({
          recipient: target.recipient,
          providerMessageId: sendJson?.messages?.[0]?.id ? String(sendJson.messages[0].id) : null,
          error: null,
        })
      } catch (error) {
        outcomes.push({
          recipient: target.recipient,
          providerMessageId: null,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return outcomes
  }

  async sendDocument(
    params: SendDocumentParams,
    actor: { userId?: number; nom?: string | null } | null = null,
  ): Promise<DocumentDeliveryDTO[]> {
    const channel = String(params.channel ?? '') as DocumentDeliveryChannel
    if (!['email', 'whatsapp', 'sms'].includes(channel)) throw new Error('Canal de diffusion invalide.')
    if (!params.documentId) throw new Error('Document requis pour la diffusion.')

    const pdf = await this.exportService.generateClinicalDocumentPdfBuffer(params.documentId)
    const patientRes = await sql<any>`
      SELECT id, nom, prenom, telephone, email FROM patient WHERE id = ${pdf.patientId}
    `.execute(this.db)
    const patient = patientRes.rows[0] ?? null

    const subject = String(params.subject ?? '').trim() || pdf.title
    const message = String(params.message ?? '').trim() || `Veuillez trouver ci-joint votre document : ${pdf.title}.`
    const recipientName = patient ? [patient.prenom, patient.nom].filter(Boolean).join(' ') : null
    const createdByName = actor?.nom ?? null

    const insertRow = (id: string, recipient: string, cc: string | null): Promise<void> =>
      sql`
        INSERT INTO document_delivery
          (id, document_id, document_title, patient_id, channel, recipient, cc, recipient_name, subject, message,
           attachment_name, status, created_by, created_by_name, created_at)
        VALUES
          (${id}, ${params.documentId}, ${pdf.title}, ${pdf.patientId}, ${channel}, ${recipient}, ${cc},
           ${recipientName}, ${subject}, ${message}, ${pdf.fileName}, 'pending',
           ${actor?.userId ?? null}, ${createdByName}, ${new Date().toISOString()})
      `.execute(this.db).then(() => undefined)

    const markSent = (id: string, providerMessageId: string | null): Promise<void> =>
      sql`
        UPDATE document_delivery
        SET status = 'sent', provider_message_id = ${providerMessageId}, sent_at = ${new Date().toISOString()}
        WHERE id = ${id}
      `.execute(this.db).then(() => undefined)

    const markFailed = (id: string, errorMessage: string): Promise<void> =>
      sql`
        UPDATE document_delivery SET status = 'failed', error_message = ${errorMessage} WHERE id = ${id}
      `.execute(this.db).then(() => undefined)

    /** Ne bascule en échec qu'une ligne encore « pending » : une ligne déjà « sent » n'est jamais écrasée. */
    const markFailedIfPending = (id: string, errorMessage: string): Promise<void> =>
      sql`
        UPDATE document_delivery SET status = 'failed', error_message = ${errorMessage}
        WHERE id = ${id} AND status = 'pending'
      `.execute(this.db).then(() => undefined)

    const readRow = async (id: string): Promise<DocumentDeliveryDTO> => {
      const row = await sql<any>`SELECT * FROM document_delivery WHERE id = ${id}`.execute(this.db)
      return toDto(row.rows[0])
    }

    if (channel === 'whatsapp') {
      // Plusieurs numéros possibles, séparés par des virgules, « ; » ou retours à la ligne.
      const config = await this.getConfig()
      const recipientInput = String(params.recipient ?? '').trim()
      const rawNumbers = splitPhoneList(recipientInput || (patient ? String(patient.telephone ?? '') : ''))
      const seen = new Set<string>()
      const targets: Array<{ recipient: string; to: string }> = []
      for (const raw of rawNumbers) {
        const to = normalizePhone(raw, config.whatsappDefaultCountryCode)
        if (!to || seen.has(to)) continue
        seen.add(to)
        targets.push({ recipient: raw, to })
      }
      if (targets.length === 0) {
        throw new Error(rawNumbers.length === 0
          ? 'Aucun numéro de téléphone destinataire renseigné.'
          : 'Aucun numéro WhatsApp valide.')
      }

      // Une ligne de journal par numéro, chacune avec son propre statut.
      const rows = targets.map(target => ({ id: crypto.randomUUID(), target }))

      let outcomes: Array<{ recipient: string; providerMessageId: string | null; error: string | null }>
      try {
        // Insertion + envoi global dans le bloc gardé : si l'insertion d'une
        // ligne échoue, les lignes encore « pending » sont marquées en échec.
        for (const row of rows) await insertRow(row.id, row.target.recipient, null)
        outcomes = await this.sendWhatsApp({
          recipients: targets, config, message, fileName: pdf.fileName, buffer: pdf.buffer,
        })
      } catch (error) {
        const messageError = error instanceof Error ? error.message : String(error)
        // Échec global (insertion, configuration, upload média…) : seules les
        // lignes encore « pending » passent en échec, jamais une ligne « sent ».
        for (const row of rows) await markFailedIfPending(row.id, messageError).catch(() => undefined)
        throw new Error(messageError)
      }

      // Application des statuts hors du try : une erreur de mise à jour ici
      // ne re-marque pas des lignes déjà passées en « sent ».
      for (const [index, outcome] of outcomes.entries()) {
        const row = rows[index]
        if (!row) continue
        if (outcome.error) await markFailed(row.id, outcome.error)
        else await markSent(row.id, outcome.providerMessageId)
      }

      const failures = outcomes.filter(outcome => outcome.error)
      if (failures.length === outcomes.length) {
        throw new Error(`Échec de l'envoi WhatsApp : aucun destinataire n'a reçu le document (${failures[0]?.error ?? 'erreur inconnue'})`)
      }

      const delivered: DocumentDeliveryDTO[] = []
      for (const row of rows) delivered.push(await readRow(row.id))
      return delivered
    }

    // Canaux e-mail / SMS : un seul destinataire, une seule ligne de journal.
    let recipient = String(params.recipient ?? '').trim()
    if (!recipient && patient) {
      recipient = channel === 'email' ? String(patient.email ?? '').trim() : String(patient.telephone ?? '').trim()
    }
    if (!recipient) {
      throw new Error(channel === 'email'
        ? 'Aucune adresse e-mail destinataire renseignée.'
        : 'Aucun numéro de téléphone destinataire renseigné.')
    }

    let ccList: string[] = []
    if (channel === 'email') {
      const parsedCc = splitEmailList(params.cc)
      ccList = parsedCc.valid
      // Une adresse CC erronée ne doit pas être abandonnée en silence.
      if (parsedCc.invalid.length > 0) {
        throw new Error(`Adresses en copie (CC) invalides : ${parsedCc.invalid.join(', ')}`)
      }
    }
    const ccPersisted = ccList.length > 0 ? ccList.join(', ') : null
    const id = crypto.randomUUID()
    await insertRow(id, recipient, ccPersisted)

    try {
      let result: { providerMessageId: string | null }
      if (channel === 'email') {
        result = await this.sendEmail({ recipient, cc: ccList, subject, message, fileName: pdf.fileName, buffer: pdf.buffer })
      } else {
        throw new Error('Canal SMS non encore disponible (prévu dans une version ultérieure).')
      }
      await markSent(id, result.providerMessageId)
    } catch (error) {
      const messageError = error instanceof Error ? error.message : String(error)
      await markFailed(id, messageError)
      throw new Error(messageError)
    }

    return [await readRow(id)]
  }

  async listDeliveries(documentId?: string | null, limit = 50): Promise<DocumentDeliveryDTO[]> {
    const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit || 50)))
    const res = documentId
      ? await sql<any>`
          SELECT * FROM document_delivery WHERE document_id = ${documentId}
          ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}
        `.execute(this.db)
      : await sql<any>`
          SELECT * FROM document_delivery ORDER BY created_at DESC, id DESC LIMIT ${safeLimit}
        `.execute(this.db)
    return res.rows.map(toDto)
  }
}
