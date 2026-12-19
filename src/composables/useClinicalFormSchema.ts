import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'
import type { ClinicalDocumentTypeDTO } from '@/composables/useClinicalDocuments'
import {
  buildSchemaRegistry,
  isV2Schema,
  normalizeFormSchema,
  resolveFormSchema,
  type ClinicalFormSchemaInput,
  type ClinicalFormSchemaSource,
  type ResolvedClinicalFormSchema,
} from '@/utils/clinicalFormSchema'

/** IPC channel already used by the app to list clinical document types. */
export const DOCUMENT_TYPES_CHANNEL = 'clinical-documents:get-types'

function asSources(types: ClinicalDocumentTypeDTO[] | null | undefined): ClinicalFormSchemaSource[] {
  if (!Array.isArray(types)) return []
  return types.map(t => ({ code: t?.code, formSchema: t?.formSchema as unknown }))
}

/**
 * Loads document types and resolves the effective schema (inheritance,
 * hidden tabs, custom fields) for a given document type.
 */
export function useClinicalFormSchema() {
  const documentTypes = ref<ClinicalDocumentTypeDTO[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  let loaded = false

  async function load(force = false): Promise<ClinicalDocumentTypeDTO[]> {
    if (loaded && !force) return documentTypes.value
    loading.value = true
    error.value = null
    try {
      const result = await ipcInvoke<ClinicalDocumentTypeDTO[]>(DOCUMENT_TYPES_CHANNEL)
      documentTypes.value = Array.isArray(result) ? result : []
      loaded = true
    } catch (e) {
      error.value = (e as Error).message
      ElMessage.error(`Erreur lors du chargement des schémas: ${error.value}`)
    } finally {
      loading.value = false
    }
    return documentTypes.value
  }

  const registry = computed(() => buildSchemaRegistry(asSources(documentTypes.value)))

  function resolve(input: ClinicalFormSchemaInput): ResolvedClinicalFormSchema {
    return resolveFormSchema(input, registry.value)
  }

  function resolveForType(
    type: ClinicalDocumentTypeDTO | null | undefined,
  ): ResolvedClinicalFormSchema {
    return resolve(type?.formSchema as ClinicalFormSchemaInput)
  }

  function resolveForCode(code: string | null | undefined): ResolvedClinicalFormSchema | null {
    if (!code) return null
    const type = documentTypes.value.find(t => t?.code === code)
    return type ? resolveForType(type) : null
  }

  function isDynamic(type: ClinicalDocumentTypeDTO | null | undefined): boolean {
    return isV2Schema(type?.formSchema)
  }

  return {
    documentTypes,
    loading,
    error,
    registry,
    load,
    resolve,
    resolveForType,
    resolveForCode,
    isDynamic,
    normalizeFormSchema,
  }
}

/** Pure helper for callers that already have the full list of document types. */
export function resolveClinicalSchema(
  input: ClinicalFormSchemaInput,
  types?: ClinicalDocumentTypeDTO[] | null,
): ResolvedClinicalFormSchema {
  return resolveFormSchema(input, buildSchemaRegistry(asSources(types)))
}
