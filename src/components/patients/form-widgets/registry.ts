import type { Component } from 'vue'
import AdmissionWidget from './AdmissionWidget.vue'
import ModeVieAtcdWidget from './ModeVieAtcdWidget.vue'
import BilanInitialWidget from './BilanInitialWidget.vue'
import FicheDiabeteWidget from './FicheDiabeteWidget.vue'
import EvolutionWidget from './EvolutionWidget.vue'
import ExamensWidget from './ExamensWidget.vue'
import SortieWidget from './SortieWidget.vue'
import OrdonnanceWidget from './OrdonnanceWidget.vue'
import AnnexeWidget from './AnnexeWidget.vue'
import CrcObesiteWidget from './CrcObesiteWidget.vue'
import CrcGestaWidget from './CrcGestaWidget.vue'
import FichePratiqueHdjWidget from './FichePratiqueHdjWidget.vue'
import ProtocoleInsulineWidget from './ProtocoleInsulineWidget.vue'

export interface ClinicalWidgetDefinition {
  /** Thin adapter rendering an existing CRH/CRC tab component. */
  component: Component
  /** Key of the `formData` sub-object the tab works on. */
  dataKey: string
  /**
   * Widget « formulaire complet » : le moteur dynamique affiche uniquement ce
   * widget (sans en-tête/onglets/pied propres) et relaie save/sign/close.
   */
  standalone?: boolean
}

/**
 * Registry of composite widgets reusable by schema-driven document types.
 * Keys are case-insensitive at resolution time (aliases included).
 */
export const clinicalWidgetRegistry: Record<string, ClinicalWidgetDefinition> = {
  admission: { component: AdmissionWidget, dataKey: 'admission' },
  modeVie: { component: ModeVieAtcdWidget, dataKey: 'modeVieAtcd' },
  modeVieAtcd: { component: ModeVieAtcdWidget, dataKey: 'modeVieAtcd' },
  bilanInitial: { component: BilanInitialWidget, dataKey: 'bilanInitial' },
  ficheDiabete: { component: FicheDiabeteWidget, dataKey: 'ficheDiabete' },
  evolution: { component: EvolutionWidget, dataKey: 'evolutionMedicale' },
  evolutionMedicale: { component: EvolutionWidget, dataKey: 'evolutionMedicale' },
  examens: { component: ExamensWidget, dataKey: 'examensComplementaires' },
  examensComplementaires: { component: ExamensWidget, dataKey: 'examensComplementaires' },
  sortie: { component: SortieWidget, dataKey: 'sortie' },
  ordonnance: { component: OrdonnanceWidget, dataKey: 'ordonnanceSortie' },
  ordonnanceSortie: { component: OrdonnanceWidget, dataKey: 'ordonnanceSortie' },
  annexe: { component: AnnexeWidget, dataKey: 'annexe' },

  // Aliases alignés sur les noms de composants seedés en base (walkthrough v2 DB)
  AdmissionTab: { component: AdmissionWidget, dataKey: 'admission' },
  ModeVieAtcdTab: { component: ModeVieAtcdWidget, dataKey: 'modeVieAtcd' },
  BilanInitialTab: { component: BilanInitialWidget, dataKey: 'bilanInitial' },
  FicheDiabeteTab: { component: FicheDiabeteWidget, dataKey: 'ficheDiabete' },
  EvolutionMedicaleTab: { component: EvolutionWidget, dataKey: 'evolutionMedicale' },
  ExamensComplementairesTab: { component: ExamensWidget, dataKey: 'examensComplementaires' },
  SortieTab: { component: SortieWidget, dataKey: 'sortie' },
  OrdonnanceSortieTab: { component: OrdonnanceWidget, dataKey: 'ordonnanceSortie' },
  AnnexeTab: { component: AnnexeWidget, dataKey: 'annexe' },

  // Lot 1-bis — formulaires dédiés restants enveloppés en widgets standalone
  CrcObesiteForm: { component: CrcObesiteWidget, dataKey: '', standalone: true },
  CrcGestaForm: { component: CrcGestaWidget, dataKey: '', standalone: true },
  FichePratiqueHdjForm: { component: FichePratiqueHdjWidget, dataKey: '', standalone: true },
  ProtocoleInsulineForm: { component: ProtocoleInsulineWidget, dataKey: '', standalone: true },
  protocoleInsuline: { component: ProtocoleInsulineWidget, dataKey: '', standalone: true },
  fichePratiqueHdj: { component: FichePratiqueHdjWidget, dataKey: '', standalone: true },
}

/** Resolve a widget definition from a schema `widget` key. */
export function getClinicalWidget(key: string | undefined | null): ClinicalWidgetDefinition | undefined {
  if (!key) return undefined
  return clinicalWidgetRegistry[key] ?? clinicalWidgetRegistry[key.toLowerCase()]
}

/** All widget keys available to the admin builder. */
export function listClinicalWidgetKeys(): string[] {
  return Object.keys(clinicalWidgetRegistry)
}
