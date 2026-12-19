/** Contrats de configuration et de résultat de l'ingestion e-mail des RDV (Lot 5). */

export interface AppointmentEmailConfig {
  enabled: boolean
  host: string
  port: number
  secure: boolean
  user: string
  /** Vide à la lecture ; `hasPassword` indique qu'un mot de passe est enregistré. */
  password: string
  hasPassword: boolean
  folder: string
  pollIntervalMinutes: number
  senderFilter: string
  markRead: boolean
}

export interface AppointmentEmailConfigInput {
  enabled?: boolean
  host?: string
  port?: number
  secure?: boolean
  user?: string
  /** Omis ou vide ⇒ conserve le mot de passe déjà enregistré. */
  password?: string
  folder?: string
  pollIntervalMinutes?: number
  senderFilter?: string
  markRead?: boolean
}

export interface EmailAppointmentRequestDTO {
  id: number
  messageId: string
  sender: string | null
  subject: string | null
  receivedAt: string | null
  rawExcerpt: string | null
  extractedName: string | null
  extractedPhone: string | null
  extractedEmail: string | null
  extractedDate: string | null
  extractedTime: string | null
  extractedMotif: string | null
  matchedPatientId: number | null
  appointmentId: number | null
  status: 'created' | 'pending_confirmation' | 'pending_patient' | 'ignored' | 'error'
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}

export interface AppointmentEmailPollResult {
  fetched: number
  processed: number
  created: number
  pendingConfirmation: number
  pendingPatient: number
  ignored: number
  errors: number
  skipped?: boolean
  message?: string
}
