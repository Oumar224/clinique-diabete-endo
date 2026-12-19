import type { AuditLogMethod } from '../dto/audit-log.dto'

/**
 * Libellés humains du journal d'audit (destinés aux non-techniciens).
 * Partagés par la capture backend (action_label) et les exports.
 */

const MODEL_LABELS: Record<string, string> = {
  'patients': 'Patient',
  'patient-actes': 'Acte patient',
  'patient-attachments': 'Pièce jointe patient',
  'appointments': 'Rendez-vous',
  'clinical-documents': 'Document clinique',
  'administrative-documents': 'Document administratif',
  'document-attachments': 'Pièce jointe document',
  'encounters': 'Contact',
  'stays': 'Séjour',
  'vital-signs': 'Signes vitaux',
  'vital-signs-items': 'Élément de signe vital',
  'trusted-person': 'Personne de confiance',
  'prescription': 'Ordonnance',
  'ordonnance-libre': 'Ordonnance libre',
  'plan-soins': 'Plan de soins',
  'form-draft': 'Brouillon de formulaire',
  'form-drafts': 'Brouillon de formulaire',
  'users': 'Utilisateur',
  'user-attachments': 'Pièce jointe utilisateur',
  'auth': 'Connexion',
  'session': 'Session',
  'settings': 'Paramètre',
  'identity': 'Identité de l’établissement',
  'services': 'Service',
  'specialties': 'Spécialité',
  'care-units': 'Unité de soins',
  'medical-units': 'Unité médicale',
  'sites': 'Site',
  'fonctions': 'Fonction',
  'localites': 'Localité',
  'currencies': 'Devise',
  'currency': 'Devise',
  'tarifs': 'Tarif',
  'acts': 'Acte médical',
  'doctors': 'Médecin',
  'favorites': 'Favori',
  'contact-origins': 'Origine du contact',
  'insurances': 'Assurance',
  'attachment-types': 'Type de pièce jointe',
  'voie-types': 'Voie d’administration',
  'dispositifs': 'Dispositif',
  'dispositif-types': 'Type de dispositif',
  'conservateurs': 'Conservateur',
  'email': 'E-mail',
  'invoices': 'Facture',
  'caisse': 'Caisse',
  'depense': 'Dépense',
  'apport': 'Apport',
  'salaire': 'Salaire',
  'commande': 'Commande',
  'fournisseur': 'Fournisseur',
  'stock': 'Stock',
  'unites-stock': 'Unité de stock',
  'medicament': 'Médicament',
  'dispensation': 'Dispensation',
  'labo': 'Laboratoire',
  'labo-commande': 'Commande laboratoire',
  'labo-stock': 'Stock laboratoire',
  'exam-request': 'Demande d’examen',
  'exam-request-attachments': 'Pièce jointe demande d’examen',
  'exam-results': 'Résultat d’examen',
  'exam-types': 'Type d’examen',
  'exam-categories': 'Catégorie d’examen',
  'exam-params': 'Paramètre d’examen',
  'dashboard': 'Tableau de bord',
  'export': 'Export',
  'system': 'Système',
  'audit-logs': 'Journal d’activité',
  'sync': 'Synchronisation',
  'app': 'Application',
}

export function auditModelLabel(model: string | null | undefined, plural = false): string {
  const raw = String(model ?? '').trim()
  if (!raw) return 'Objet inconnu'
  const label = MODEL_LABELS[raw] ?? raw.replace(/[-_]+/g, ' ').replace(/^\w/, c => c.toUpperCase())
  if (!plural) return label
  if (label.endsWith('s') || label.endsWith('x')) return label
  return `${label}s`
}

const ACTION_SUFFIX_LABELS: Record<string, string> = {
  'sign': 'Signature',
  'export': 'Export',
  'export-pdf': 'Téléchargement PDF',
  'preview': 'Aperçu',
  'purge': 'Purge',
  'set-retention': 'Modification de la durée de conservation',
  'get-retention': 'Consultation de la durée de conservation',
  'encaisser': 'Encaissement',
  'payer': 'Paiement',
  'valider': 'Validation',
  'validate': 'Validation',
  'validate-password': 'Modification du mot de passe',
  'terminate-contract': 'Résiliation de contrat',
  'reactivate-contract': 'Réactivation de contrat',
  'upsert': 'Enregistrement',
  'sync-relations': 'Mise à jour des relations',
  'list': 'Consultation',
  'list-types': 'Consultation des types',
  'get': 'Consultation',
  'get-types': 'Consultation des types',
  'get-relations': 'Consultation des relations',
  'find': 'Recherche',
  'search': 'Recherche',
  'create': 'Création',
  'create-type': 'Création d’un type',
  'update': 'Modification',
  'update-type': 'Modification d’un type',
  'delete': 'Suppression',
  'delete-type': 'Suppression d’un type',
  'remove': 'Suppression',
  'unlink': 'Suppression',
  'login': 'Connexion',
  'logout': 'Déconnexion',
  'send-reset-password': 'Envoi d’un lien de réinitialisation',
  'reset-password': 'Réinitialisation du mot de passe',
  'import': 'Import',
  'generate': 'Génération',
  'upload': 'Téléversement',
  'download': 'Téléchargement',
  'approve': 'Approbation',
  'reject': 'Rejet',
  'annuler': 'Annulation',
}

export function auditRoleLabel(role: string | null | undefined): string {
  const value = String(role ?? '').toUpperCase()
  const labels: Record<string, string> = {
    ADMIN: 'Administrateur',
    MEDECIN: 'Médecin',
    SECRETAIRE: 'Secrétaire',
    PHARMACIEN: 'Pharmacien',
    COMPTABLE: 'Comptable',
    INFIRMIER: 'Infirmier',
  }
  return labels[value] ?? (role ? String(role) : '')
}

export function auditStatusLabel(status: string | null | undefined): string {
  const value = String(status ?? '').toLowerCase()
  if (['success', 'succes', 'succès', 'ok', 'created', 'updated', 'deleted'].includes(value)) return 'Réussi'
  if (['error', 'failed', 'failure', 'echec', 'échec'].includes(value)) return 'En erreur'
  if (['denied', 'access_denied', 'refused'].includes(value)) return 'Refusé'
  return status ? String(status) : ''
}

/** Objet concerné lisible (ex. « Patient n° 42 »). */
export function auditObjectLabel(model: string | null | undefined, resId: string | number | null | undefined): string {
  const label = auditModelLabel(model)
  if (resId === undefined || resId === null || String(resId).trim() === '') return label
  return `${label} n° ${resId}`
}

export function auditMethodLabel(method: string | null | undefined): string {
  switch (String(method ?? '').toLowerCase()) {
    case 'create': return 'Création'
    case 'read': return 'Consultation'
    case 'write': return 'Modification'
    case 'unlink': return 'Suppression'
    case 'action': return 'Action'
    case 'login': return 'Connexion'
    case 'logout': return 'Déconnexion'
    case 'access_denied': return 'Accès refusé'
    default: return 'Action'
  }
}

/** Libellé lisible d'une action à partir du canal IPC (ex. `patients:list`). */
export function auditActionLabel(
  channel: string | null | undefined,
  method?: string | null,
): string {
  const rawChannel = String(channel ?? '')
  const separator = rawChannel.indexOf(':')
  const action = separator >= 0 ? rawChannel.slice(separator + 1).toLowerCase() : rawChannel.toLowerCase()
  const normalizedMethod = String(method ?? '').toLowerCase()

  if (normalizedMethod === 'access_denied' || action === 'access-denied') return 'Accès refusé'
  if (normalizedMethod === 'login') return 'Connexion'
  if (normalizedMethod === 'logout') return 'Déconnexion'
  if (action && ACTION_SUFFIX_LABELS[action]) return ACTION_SUFFIX_LABELS[action]

  // Préfixes d'action (ex. `update-profile`, `set-something`)
  if (action.startsWith('create')) return 'Création'
  if (action.startsWith('update')) return 'Modification'
  if (action.startsWith('delete') || action.startsWith('remove')) return 'Suppression'
  if (action.startsWith('get') || action.startsWith('list') || action.startsWith('find') || action.startsWith('search')) return 'Consultation'
  if (action.startsWith('export')) return 'Export'
  if (action.startsWith('sign')) return 'Signature'
  if (action.startsWith('validate')) return 'Validation'

  return auditMethodLabel(normalizedMethod as AuditLogMethod)
}
