// Types historiques des schémas de formulaires vierges (domaine blank-forms,
// fusionné dans les documents cliniques par la migration 130).
// Le domaine d'exécution (services/handlers/dto) a été supprimé ; ces
// déclarations restent nécessaires aux données de seed de la migration 127.

export type BlankFormCategory = 'fiche' | 'lettre' | 'ordonnance' | 'protocole'

export type BlankFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'static'
  | 'repeatable'

export interface BlankFormFieldSchema {
  key: string
  label: string
  type: BlankFormFieldType
  required?: boolean
  defaultValue?: unknown
  options?: Array<{ label: string; value: string }>
  placeholder?: string
  helpText?: string
  layout?: { width: number }
  /** Rendered as inert text for `type: 'static'`. */
  text?: string
  /** Sub-fields for `type: 'repeatable'`. */
  fields?: BlankFormFieldSchema[]
}

export interface BlankFormSectionSchema {
  key: string
  title?: string
  fields: BlankFormFieldSchema[]
}

export interface FormSchema {
  sections: BlankFormSectionSchema[]
}