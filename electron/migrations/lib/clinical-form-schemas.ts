import type { ClinicalFormField, ClinicalFormSchemaV2, ClinicalFormTab } from '../../dto/clinical-document-type.dto'

/**
 * Définitions partagées des schémas de formulaires cliniques (schéma v2).
 *
 * Ces données sont utilisées par la migration 133 pour seeder `form_schema` et
 * par le moteur d'export (`export-templates.ts`) pour résoudre `extends` /
 * `hiddenTabs`. Le contrat de types est aligné avec le frontend.
 */

/** Les 9 onglets partagés par CRH_DIABETE et CRC_DIABETE. */
const BASE_TAB_DEFS: Array<{ key: string; title: string; widget: string; fields?: ClinicalFormField[] }> = [
  {
    key: 'admission',
    title: 'Admission',
    widget: 'AdmissionTab',
    fields: [
      { key: 'dateEntree', label: 'Date d’entrée', type: 'date' },
      { key: 'motifHospitalisation', label: 'Motif', type: 'textarea' },
      { key: 'serviceAccueil', label: 'Service d’accueil', type: 'text' },
    ],
  },
  {
    key: 'modeVie',
    title: 'Mode de Vie / ATCD',
    widget: 'ModeVieAtcdTab',
    fields: [
      { key: 'situationFamiliale', label: 'Situation familiale', type: 'text' },
      { key: 'isolement', label: 'Isolement', type: 'checkbox' },
    ],
  },
  {
    key: 'ficheDiabete',
    title: 'Fiche Diabète',
    widget: 'FicheDiabeteTab',
    fields: [
      { key: 'dateDiagnostic', label: 'Date du diagnostic', type: 'date' },
      { key: 'typeDiabete', label: 'Type de diabète', type: 'select', options: [
        { label: 'Type 1', value: 'Type 1' },
        { label: 'Type 2', value: 'Type 2' },
        { label: 'Autre', value: 'Autre' },
      ] },
    ],
  },
  {
    key: 'bilanInitial',
    title: 'Bilan Initial',
    widget: 'BilanInitialTab',
    fields: [
      { key: 'histoireRecent', label: 'Histoire récente de la maladie', type: 'textarea' },
      { key: 'traitementEntree', label: 'Traitement à l’entrée', type: 'textarea' },
    ],
  },
  {
    key: 'examens',
    title: 'Examens Complémentaires',
    widget: 'ExamensComplementairesTab',
    fields: [
      { key: 'imagerieTests', label: 'Imagerie / Tests', type: 'repeatable', fields: [] },
    ],
  },
  {
    key: 'evolution',
    title: 'Évolution et avis',
    widget: 'EvolutionMedicaleTab',
    fields: [
      { key: 'journalEvolution', label: 'Journal d’évolution', type: 'repeatable', fields: [] },
    ],
  },
  {
    key: 'ordonnance',
    title: 'Ordonnance',
    widget: 'OrdonnanceSortieTab',
    fields: [
      { key: 'ordonnanceSortie', label: 'Ordonnance de sortie', type: 'repeatable', fields: [] },
    ],
  },
  {
    key: 'sortie',
    title: 'Sortie',
    widget: 'SortieTab',
    fields: [
      { key: 'dateSortie', label: 'Date de sortie', type: 'date' },
      { key: 'destinationSortie', label: 'Destination', type: 'text' },
    ],
  },
  {
    key: 'annexe',
    title: 'Annexes',
    widget: 'AnnexeTab',
    fields: [],
  },
]

function buildBaseTabs(): ClinicalFormTab[] {
  return BASE_TAB_DEFS.map(({ key, title, widget, fields }) => ({
    key,
    title,
    sections: [{ key: `${key}Section`, title, widget, fields: fields ?? [] }],
  }))
}

/** Schéma v2 complet de la base CRH_DIABETE. */
export const CRH_DIABETE_FORM_SCHEMA: ClinicalFormSchemaV2 = {
  version: 2,
  tabs: buildBaseTabs(),
  customFields: [],
}

/**
 * Schéma v2 complet de la base CRC_DIABETE.
 *
 * Même structure que la CRH sauf la fiche diabète : complètement absente du CRC
 * (onglet masqué via `hiddenTabs`, les données déjà saisies restent en base mais
 * ne sont plus affichées ni exportées). L'onglet évolution reste visible.
 */
export const CRC_DIABETE_FORM_SCHEMA: ClinicalFormSchemaV2 = {
  version: 2,
  tabs: buildBaseTabs(),
  hiddenTabs: ['ficheDiabete'],
  customFields: [],
}

/** Registre des schémas de base, utilisé pour résoudre `extends`. */
export const CLINICAL_FORM_BASE_SCHEMAS: Record<string, ClinicalFormSchemaV2> = {
  CRH_DIABETE: CRH_DIABETE_FORM_SCHEMA,
  CRC_DIABETE: CRC_DIABETE_FORM_SCHEMA,
}

/** Motifs de recherche (code puis nom) pour résoudre un service par spécialité. */
export const SERVICE_LOOKUP_PATTERNS: Record<string, string[]> = {
  CARDIO: ['CARDIO', 'CARDIOLOGIE'],
  ENDO: ['ENDO', 'ENDOCRINO', 'ENDOCRINOLOGIE', 'DIABETO'],
  MED_GEN: ['MED-GEN', 'MEDECINE GENERALE', 'MÉDECINE GÉNÉRALE', 'CONSULTATION GENERALE', 'CONSULTATION GÉNÉRALE', 'GENERALE'],
}

export interface ClinicalDocumentTypeVariantSeed {
  id: string
  code: string
  label: string
  description: string
  category: string
  contactTypes: string[]
  extendsFrom: 'CRH_DIABETE' | 'CRC_DIABETE'
  hiddenTabs: string[]
  serviceKey: keyof typeof SERVICE_LOOKUP_PATTERNS
}

/** Les 6 variantes CRH/CRC (3 spécialités × hospitalisation/consultation). */
export const CLINICAL_DOCUMENT_TYPE_VARIANTS: ClinicalDocumentTypeVariantSeed[] = [
  {
    id: 'c1000000-0000-4000-8000-000000000001',
    code: 'CRH_CARDIO',
    label: 'Compte-Rendu d’Hospitalisation — Cardiologie',
    description: 'CRH pour un patient suivi en cardiologie (fiche diabète masquée).',
    category: 'hospitalization',
    contactTypes: ['hospitalisation'],
    extendsFrom: 'CRH_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'CARDIO',
  },
  {
    id: 'c1000000-0000-4000-8000-000000000002',
    code: 'CRH_ENDO',
    label: 'Compte-Rendu d’Hospitalisation — Endocrinologie',
    description: 'CRH pour un patient suivi en endocrinologie (fiche diabète masquée).',
    category: 'hospitalization',
    contactTypes: ['hospitalisation'],
    extendsFrom: 'CRH_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'ENDO',
  },
  {
    id: 'c1000000-0000-4000-8000-000000000003',
    code: 'CRH_MED_GEN',
    label: 'Compte-Rendu d’Hospitalisation — Médecine générale',
    description: 'CRH pour un patient suivi en médecine générale (fiche diabète masquée).',
    category: 'hospitalization',
    contactTypes: ['hospitalisation'],
    extendsFrom: 'CRH_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'MED_GEN',
  },
  {
    id: 'c1000000-0000-4000-8000-000000000004',
    code: 'CRC_CARDIO',
    label: 'Compte-Rendu de Consultation — Cardiologie',
    description: 'CRC pour un patient suivi en cardiologie (fiche diabète masquée).',
    category: 'consultation',
    contactTypes: ['consultation'],
    extendsFrom: 'CRC_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'CARDIO',
  },
  {
    id: 'c1000000-0000-4000-8000-000000000005',
    code: 'CRC_ENDO',
    label: 'Compte-Rendu de Consultation — Endocrinologie',
    description: 'CRC pour un patient suivi en endocrinologie (fiche diabète masquée).',
    category: 'consultation',
    contactTypes: ['consultation'],
    extendsFrom: 'CRC_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'ENDO',
  },
  {
    id: 'c1000000-0000-4000-8000-000000000006',
    code: 'CRC_MED_GEN',
    label: 'Compte-Rendu de Consultation — Médecine générale',
    description: 'CRC pour un patient suivi en médecine générale (fiche diabète masquée).',
    category: 'consultation',
    contactTypes: ['consultation'],
    extendsFrom: 'CRC_DIABETE',
    hiddenTabs: ['ficheDiabete'],
    serviceKey: 'MED_GEN',
  },
]

/** Codes des 6 variantes, pratiques pour le `down()`. */
export const VARIANT_CODES: string[] = CLINICAL_DOCUMENT_TYPE_VARIANTS.map((v) => v.code)

/** Fabrique le `form_schema` d'une variante (héritage + onglets masqués). */
export function buildVariantSchema(variant: ClinicalDocumentTypeVariantSeed): ClinicalFormSchemaV2 {
  return {
    version: 2,
    extends: variant.extendsFrom,
    hiddenTabs: [...variant.hiddenTabs],
  }
}
