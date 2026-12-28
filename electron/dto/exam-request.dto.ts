export type ExamRequestStatut = 'en_attente' | 'en_cours' | 'realise' | 'annule'
export type ExamRequestPriorite = 'normale' | 'urgente'
export type ExamRequestStatutPaiement = 'non_paye' | 'partiel' | 'paye' | 'exonere'

export interface ExamRequestDto {
  id?: number
  numero?: string
  patientId?: number
  encounterId?: number
  type?: 'imagerie' | 'laboratoire' | 'avis'
  examenId?: number
  examIds?: number[]
  specialite?: string
  specialtyId?: number
  plannedHour?: number
  plannedDate?: string
  motif?: string
  statut?: ExamRequestStatut
  priorite?: ExamRequestPriorite

  /** Patient externe : demande sans dossier patient. */
  patientExterne?: boolean
  externeNom?: string
  externePrenom?: string
  externeSexe?: string
  externeDateNaissance?: string
  externeTelephone?: string
  externeAdresse?: string

  /** Prescripteur externe (hors clinique). */
  prescripteurExterneNom?: string
  prescripteurExterneStructure?: string
  prescripteurExterneTelephone?: string

  /** Prélèvement. */
  prelevementType?: string
  prelevementAt?: string
  prelevementPar?: number

  /** Facturation. */
  factureId?: number
  montant?: number
  /** Montant total brut avant remise. */
  montantBrut?: number
  montantTotal?: number
  /** Montant net dû après remise (alias de `montant`). */
  montantNet?: number
  /** Pourcentage de remise 0–100. */
  remisePct?: number
  statutPaiement?: ExamRequestStatutPaiement
  /** Somme des encaissements enregistrés (lecture). */
  montantPaye?: number

  validatedAt?: string
  realizedAt?: string
  realizedBy?: number
  realizedByName?: string
  realisateurId?: number
  realisateurNom?: string
  resultat?: string
  prescripteurId?: number
  createdBy?: number
  createdAt?: string
  updatedAt?: string

  // Champs de lecture (jointures)
  prescripteurNom?: string
  examenLabel?: string
  specialtyName?: string
  patientNom?: string
  patientPrenom?: string
}
