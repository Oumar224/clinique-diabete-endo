/**
 * Types partagés pour les formulaires cliniques dynamiques (schéma v2).
 *
 * Ce contrat doit rester aligné avec le frontend (`src/utils/clinicalFormSchema.ts`).
 * Il est volontairement sans dépendance runtime (types uniquement) afin de pouvoir
 * être importé aussi bien par le service d'export que par les migrations de seed.
 */
export type ClinicalFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'autocomplete'
  | 'static'
  | 'repeatable'
  | 'group'

export interface ClinicalFormField {
  key: string
  label?: string
  type: ClinicalFormFieldType
  required?: boolean
  defaultValue?: unknown
  options?: { label: string; value: unknown }[]
  placeholder?: string
  helpText?: string
  validators?: { type: string; params?: any }[]
  conditional?: { field: string; value: unknown }
  layout?: { width?: number }
  /** Texte affiché pour les champs `static` (intertitres). */
  text?: string
  /** Champs imbriqués pour `repeatable` / `group`. */
  fields?: ClinicalFormField[]
  /** Widget composite enregistré (rendu délégué au registry frontend). */
  widget?: string
  props?: Record<string, unknown>
  /** Tolérance aux anciens schémas plats qui utilisaient `name` au lieu de `key`. */
  name?: string
}

export interface ClinicalFormSection {
  key: string
  title?: string
  /** Widget composite enregistré (ex. `FicheDiabeteTab`). */
  widget?: string
  fields?: ClinicalFormField[]
  props?: Record<string, unknown>
}

export interface ClinicalFormTab {
  key: string
  title: string
  icon?: string
  sections: ClinicalFormSection[]
}

/** Schéma v2 stocké dans `clinical_document_types.form_schema`. */
export interface ClinicalFormSchemaV2 {
  version: 2
  /** Code du type de document dont on hérite (ex. `CRH_DIABETE`). */
  extends?: string
  /** Clés d'onglets à masquer après résolution (ex. `['ficheDiabete']`). */
  hiddenTabs?: string[]
  tabs?: ClinicalFormTab[]
  /** Champs ajoutés par l'admin, rendus automatiquement (UI + PDF). */
  customFields?: ClinicalFormField[]
}

/** Ancien schéma plat (formats 127/130 et documents existants). */
export interface FormFieldSchema {
  key?: string
  /** Ancien nom de la clé, normalisé en `key` via `key ?? name`. */
  name?: string
  label?: string
  type?: string
  required?: boolean
  options?: { label: string; value: any }[]
  placeholder?: string
  defaultValue?: unknown
  helpText?: string
  validators?: { type: string; params?: any }[]
  conditional?: { field: string; value: any }
  layout?: { width?: number }
  text?: string
  fields?: FormFieldSchema[]
  widget?: string
  props?: Record<string, unknown>
}

export interface ClinicalDocumentTypeDTO {
  id?: number
  code?: string
  label?: string
  description?: string
  /** Schéma plat legacy OU schéma v2 (avec héritage / champs custom). */
  formSchema?: ClinicalFormField[] | ClinicalFormSchemaV2
  category?: string
  isActive?: boolean
  createdAt?: string
  acteIdDeclenche?: number
  acteLabel?: string
  acteCode?: string
  prixUnitaire?: number
  contactTypes?: string[]
  /** IDs de services associés (auto-détection CS/Hospi depuis le contact). */
  serviceIds?: number[]
}
