import type { Invoice } from '@/composables/useInvoices'
import type { LaboFactureComptable } from '@/composables/useLaboFactures'

/** Ligne affichée dans l'onglet Facturation, toutes origines confondues. */
export interface FactureRow {
  id: number
  numero: string
  date: string
  patient_prenom: string
  patient_nom: string
  montant_total: number
  montant_restant: number
  status: string
  mode_paiement?: string | null
  origine: 'Cabinet' | 'Laboratoire'
  patient_externe: boolean
  assurance_nom?: string
  remise_pct?: number
  tva_pct?: number
  part_patient?: number
  /** Facture du cabinet, absente pour une ligne laboratoire. */
  invoice?: Invoice
  /** Demande de laboratoire, absente pour une ligne cabinet. */
  labo?: LaboFactureComptable
}

/**
 * Traduit le statut de paiement du laboratoire vers le vocabulaire des
 * factures du cabinet, afin que le filtre « Statut » reste commun aux deux.
 *
 * @param statut - Statut de paiement d'une demande d'examen.
 * @returns Le statut équivalent côté facturation.
 */
export function statutLaboVersStatus(statut: LaboFactureComptable['statutPaiement']): string {
  switch (statut) {
    case 'paye':
      return 'payé'
    case 'partiel':
      return 'partiel'
    case 'exonere':
      return 'exonéré'
    default:
      return 'en_attente'
  }
}

/** Convertit une facture du cabinet en ligne d'affichage. */
export function toCabinetRow(inv: Invoice): FactureRow {
  return {
    id: inv.id ?? 0,
    numero: inv.numero,
    date: inv.date,
    patient_prenom: inv.patient_prenom ?? '',
    patient_nom: inv.patient_nom ?? '',
    montant_total: inv.montant_total,
    montant_restant: inv.montant_restant,
    status: inv.status,
    mode_paiement: inv.mode_paiement,
    origine: 'Cabinet',
    patient_externe: false,
    assurance_nom: inv.assurance_nom,
    remise_pct: inv.remise_pct,
    tva_pct: inv.tva_pct,
    part_patient: inv.part_patient,
    invoice: inv,
  }
}

/**
 * Convertit une facture laboratoire en ligne d'affichage.
 *
 * Le nom du patient provient déjà de la normalisation backend : dossier
 * interne ou patient externe saisi au comptoir.
 */
export function toLaboRow(facture: LaboFactureComptable): FactureRow {
  return {
    id: facture.id,
    numero: facture.numero ?? '—',
    date: facture.date ?? '',
    patient_prenom: '',
    patient_nom: facture.patient,
    montant_total: facture.montant,
    montant_restant: facture.reste,
    status: statutLaboVersStatus(facture.statutPaiement),
    mode_paiement: null,
    origine: 'Laboratoire',
    patient_externe: facture.patientExterne,
    labo: facture,
  }
}

/**
 * Fusionne les deux origines en une seule liste.
 *
 * @param invoices - Factures du cabinet.
 * @param laboFactures - Demandes d'examen facturables du laboratoire.
 * @returns Les lignes cabinet puis laboratoire.
 */
export function buildFactureRows(
  invoices: readonly Invoice[],
  laboFactures: readonly LaboFactureComptable[],
): FactureRow[] {
  return [...invoices.map(toCabinetRow), ...laboFactures.map(toLaboRow)]
}

export interface FactureRowFilters {
  status?: string
  search?: string
}

/**
 * Applique le filtre de statut puis la recherche libre (numéro, nom, prénom).
 *
 * @param rows - Lignes issues de {@link buildFactureRows}.
 * @param filters - Statut exact et terme de recherche insensible à la casse.
 * @returns Le sous-ensemble correspondant.
 */
export function filterFactureRows(
  rows: readonly FactureRow[],
  filters: FactureRowFilters = {},
): FactureRow[] {
  let result = [...rows]
  if (filters.status) {
    result = result.filter((row) => row.status === filters.status)
  }
  const q = filters.search?.trim().toLowerCase()
  if (!q) return result
  return result.filter(
    (row) =>
      row.numero.toLowerCase().includes(q) ||
      row.patient_nom.toLowerCase().includes(q) ||
      row.patient_prenom.toLowerCase().includes(q),
  )
}
