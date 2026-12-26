export type DocumentDeliveryChannel = 'email' | 'whatsapp' | 'sms'
export type DocumentDeliveryStatus = 'pending' | 'sent' | 'failed'

export interface DocumentDeliveryDTO {
  id: string
  documentId: string
  documentTitle: string | null
  patientId: number | null
  channel: DocumentDeliveryChannel
  recipient: string
  /** Copie (CC) e-mail : liste d'adresses jointes par «, » ; null si absente. */
  cc: string | null
  recipientName: string | null
  subject: string | null
  message: string | null
  attachmentName: string | null
  status: DocumentDeliveryStatus
  providerMessageId: string | null
  errorMessage: string | null
  createdBy: number | null
  createdByName: string | null
  createdAt: string
  sentAt: string | null
}

export interface DocumentDeliveryConfig {
  whatsappEnabled: boolean
  whatsappPhoneNumberId: string
  /** Masqué à la lecture ; `hasWhatsappToken` indique sa présence. */
  whatsappAccessToken: string
  hasWhatsappToken: boolean
  whatsappTemplateName: string
  whatsappTemplateLanguage: string
  whatsappApiVersion: string
  whatsappDefaultCountryCode: string
  smsEnabled: boolean
}

export interface DocumentDeliveryConfigInput {
  whatsappEnabled?: boolean
  whatsappPhoneNumberId?: string
  /** Omis ou vide ⇒ conserve le jeton déjà enregistré. */
  whatsappAccessToken?: string
  whatsappTemplateName?: string
  whatsappTemplateLanguage?: string
  whatsappApiVersion?: string
  whatsappDefaultCountryCode?: string
  smsEnabled?: boolean
}

export interface SendDocumentParams {
  documentId: string
  channel: DocumentDeliveryChannel
  /**
   * Destinataire principal. Pour WhatsApp, peut contenir plusieurs numéros
   * séparés par des virgules, points-virgules ou retours à la ligne.
   */
  recipient?: string | null
  /** Copies (CC), e-mail uniquement. Ignoré pour les canaux WhatsApp / SMS. */
  cc?: string[] | null
  subject?: string | null
  message?: string | null
}
