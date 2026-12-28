import { ref } from 'vue'
import { ipcInvoke } from '@/utils/ipc'

/** Statut de paiement d'une demande de laboratoire. */
export type LaboStatutPaiement = 'non_paye' | 'partiel' | 'paye' | 'exonere'

/** Facture laboratoire exposée à l'onglet Facturation de la comptabilité. */
export interface LaboFactureComptable {
  id: number
  numero: string | null
  date: string | null
  patient: string
  patientExterne: boolean
  montant: number
  montantBrut: number
  remisePct: number
  montantPaye: number
  reste: number
  statutPaiement: LaboStatutPaiement
  examenLabel: string | null
  statut: string | null
}

export interface LaboFacturesFilters {
  dateDebut?: string
  dateFin?: string
  search?: string
}

/**
 * Accès aux factures du laboratoire pour la comptabilité.
 *
 * Canal IPC consommé : `labo:factures` (rôles COMPTABLE / SECRETAIRE).
 * Ne touche pas au store partagé `invoices` : les deux origines restent
 * séparées côté état, la fusion se fait à l'affichage.
 */
export function useLaboFactures() {
  const laboFactures = ref<LaboFactureComptable[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  /**
   * Charge les factures laboratoire de la période.
   *
   * @param filters - Bornes de date incluses et terme de recherche libre.
   */
  async function fetchLaboFactures(filters: LaboFacturesFilters = {}): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const params: Record<string, string> = {}
      if (filters.dateDebut) params.dateDebut = filters.dateDebut
      if (filters.dateFin) params.dateFin = filters.dateFin
      if (filters.search?.trim()) params.search = filters.search.trim()
      const rows = await ipcInvoke<LaboFactureComptable[]>(
        'labo:factures',
        params,
        { silent: true },
      )
      laboFactures.value = rows ?? []
    } catch (e) {
      error.value = (e as Error).message
      laboFactures.value = []
    } finally {
      loading.value = false
    }
  }

  return { laboFactures, loading, error, fetchLaboFactures }
}
