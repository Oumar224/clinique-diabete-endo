import { inject, type InjectionKey } from 'vue'

/**
 * Shared context provided by `DynamicClinicalForm` to widget adapters.
 * Adapters stay thin: they only forward this context to the existing CRH/CRC
 * tab components — no business logic is duplicated here.
 */
export interface ClinicalWidgetContext {
  /** Full document form data (read-only access to sibling sections). */
  formData: Record<string, any>
  readonly: boolean
  fieldMeta: Record<string, string>
  patientId: number | null
  age: number | null
  sexe: string | null
  documentId: string | null
  contactId: string | null
  contactDisplay: string | null
  documentCreatedAt: string | null
  /** Document signé (re-signature) — transmis aux widgets standalone. */
  resigning: boolean
  /** Affichage sans en-tête (page plein écran) — transmis aux widgets standalone. */
  hideHeader: boolean
  /** Mark the document as locally modified (autosave/UI status). */
  notifyChange: () => void
  /** Optional parameter-history hooks (no-op when the host has no dialogs). */
  openHistory: (path: string) => void
  openMultiHistory: (group: string) => void
}

export const ClinicalWidgetContextKey: InjectionKey<ClinicalWidgetContext> = Symbol('ClinicalWidgetContext')

export function useClinicalWidgetContext(): ClinicalWidgetContext {
  const ctx = inject(ClinicalWidgetContextKey, null)
  if (!ctx) {
    throw new Error('[form-widgets] Widget used outside DynamicClinicalForm')
  }
  return ctx
}
