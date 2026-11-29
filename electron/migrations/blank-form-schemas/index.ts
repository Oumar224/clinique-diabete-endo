import type { BlankFormCategory, FormSchema } from '../../dto/blank-form.dto'
import {
  FICHE_PRATIQUE_HDJ_SCHEMA,
  FICHE_REFERENCE_PATIENT_SCHEMA,
} from './fiches'
import {
  LETTRE_BILAN_OPH_CARDIO_SCHEMA,
  LETTRE_DEMANDE_AVIS_SCHEMA,
} from './lettres'
import {
  ORDO_GROUPES_SCHEMA,
  ORDO_SORTIE_SCHEMA,
} from './ordonnances'
import {
  PROTOCOLE_INSULINE_LENTE_SCHEMA,
  PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
} from './protocoles'

export interface BlankFormTemplateSeed {
  id: string
  code: string
  label: string
  description: string
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
}

export const BLANK_FORM_TEMPLATE_SEEDS: BlankFormTemplateSeed[] = [
  {
    id: 'b1000000-0000-4000-8000-000000000001',
    code: 'fiche-pratique-hdj',
    label: 'Fiche pratique HDJ',
    description: 'Fiche pratique d’hospitalisation de jour (holters, IPS, ECG, bilan).',
    category: 'fiche',
    formSchema: FICHE_PRATIQUE_HDJ_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    code: 'lettre-bilan-oph-cardio',
    label: 'Lettre bilan ophtalmologique & cardiologique',
    description: 'Lettre de bilan avec cases ophtalmologique / cardiologique.',
    category: 'lettre',
    formSchema: LETTRE_BILAN_OPH_CARDIO_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000003',
    code: 'lettre-demande-avis',
    label: 'Lettre de demande d’avis',
    description: 'Demande d’avis spécialisé (consultation, bilan ou suivi).',
    category: 'lettre',
    formSchema: LETTRE_DEMANDE_AVIS_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000004',
    code: 'ordo-groupes',
    label: 'Ordonnance — patients groupés',
    description: 'Ordonnance avec groupes de médicaments, quantités et protocole insuline.',
    category: 'ordonnance',
    formSchema: ORDO_GROUPES_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000005',
    code: 'ordo-sortie',
    label: 'Ordonnance de sortie',
    description: 'Ordonnance de sortie avec listes répétables et protocole de plaie.',
    category: 'ordonnance',
    formSchema: ORDO_SORTIE_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000006',
    code: 'fiche-reference-patient',
    label: 'Fiche référence patient',
    description: 'Fiche de référence avec constantes à l’admission et à la référence.',
    category: 'fiche',
    formSchema: FICHE_REFERENCE_PATIENT_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000007',
    code: 'protocole-insuline-lente',
    label: 'Protocole insulinothérapie LENTE',
    description: 'Grille d’ajustement LENTE avec insulatard du soir.',
    category: 'protocole',
    formSchema: PROTOCOLE_INSULINE_LENTE_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000008',
    code: 'protocole-insuline-semi-lente',
    label: 'Protocole insulinothérapie SEMI-LENTE',
    description: 'Grille d’ajustement SEMI-LENTE avec insulatard matin et soir.',
    category: 'protocole',
    formSchema: PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
    active: true,
  },
]
