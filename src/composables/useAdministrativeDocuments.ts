import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'

// ─── Types ──────────────────────────────────────────────────────────────────

export interface AdministrativeDocumentTypeDTO {
  id: string
  code: string
  label: string
  active: boolean
  sortOrder: number
}

export interface AdministrativeDocumentDTO {
  id: string
  documentNumber: string
  typeCode: string | null
  typeLabel: string | null
  subject: string
  bodyHtml: string
  status: 'draft' | 'signed'
  signedAt: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateAdministrativeDocumentInput {
  typeCode?: string | null
  subject: string
  bodyHtml: string
  createdBy?: string | null
}

export interface UpdateAdministrativeDocumentInput {
  typeCode?: string | null
  subject?: string
  bodyHtml?: string
}

// ─── Composable ──────────────────────────────────────────────────────────────

export function useAdministrativeDocuments() {
  const types = ref<AdministrativeDocumentTypeDTO[]>([])
  const documents = ref<AdministrativeDocumentDTO[]>([])
  const selectedDocument = ref<AdministrativeDocumentDTO | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  function reportError(prefix: string, e: unknown): void {
    const msg = (e as Error)?.message || prefix
    error.value = msg
    ElMessage.error(`${prefix}: ${msg}`)
  }

  async function fetchTypes(): Promise<void> {
    error.value = null
    try {
      types.value = await ipcInvoke<AdministrativeDocumentTypeDTO[]>(
        'administrative-documents:list-types', undefined, { silent: true },
      )
    } catch (e) {
      reportError('Erreur lors du chargement des types', e)
      types.value = []
    }
  }

  async function fetchDocuments(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      documents.value = await ipcInvoke<AdministrativeDocumentDTO[]>(
        'administrative-documents:list', undefined, { silent: true },
      )
    } catch (e) {
      reportError('Erreur lors du chargement des documents', e)
      documents.value = []
    } finally {
      loading.value = false
    }
  }

  async function getDocument(id: string): Promise<AdministrativeDocumentDTO | null> {
    error.value = null
    try {
      return await ipcInvoke<AdministrativeDocumentDTO>(
        'administrative-documents:get', { id }, { silent: true },
      )
    } catch (e) {
      reportError('Erreur lors du chargement du document', e)
      return null
    }
  }

  async function createDocument(
    input: CreateAdministrativeDocumentInput,
  ): Promise<AdministrativeDocumentDTO | null> {
    error.value = null
    try {
      const doc = await ipcInvoke<AdministrativeDocumentDTO>(
        'administrative-documents:create', input, { silent: true },
      )
      documents.value.unshift(doc)
      selectedDocument.value = doc
      ElMessage.success('Document créé')
      return doc
    } catch (e) {
      reportError('Erreur lors de la création du document', e)
      return null
    }
  }

  async function updateDocument(
    id: string,
    input: UpdateAdministrativeDocumentInput,
  ): Promise<AdministrativeDocumentDTO | null> {
    error.value = null
    try {
      const doc = await ipcInvoke<AdministrativeDocumentDTO>(
        'administrative-documents:update', { id, ...input }, { silent: true },
      )
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = doc
      if (selectedDocument.value?.id === id) selectedDocument.value = doc
      ElMessage.success('Brouillon enregistré')
      return doc
    } catch (e) {
      reportError('Erreur lors de l\'enregistrement', e)
      return null
    }
  }

  async function signDocument(
    id: string,
    userId?: string | null,
  ): Promise<AdministrativeDocumentDTO | null> {
    error.value = null
    try {
      const doc = await ipcInvoke<AdministrativeDocumentDTO>(
        'administrative-documents:sign', { id, userId }, { silent: true },
      )
      const signed = { ...doc, status: 'signed' as const }
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = signed
      if (selectedDocument.value?.id === id) selectedDocument.value = signed
      ElMessage.success('Document signé et verrouillé')
      return signed
    } catch (e) {
      reportError('Erreur lors de la signature', e)
      return null
    }
  }

  async function deleteDocument(id: string): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('administrative-documents:delete', { id }, { silent: true })
      documents.value = documents.value.filter((d) => d.id !== id)
      if (selectedDocument.value?.id === id) selectedDocument.value = null
      ElMessage.success('Document supprimé')
      return true
    } catch (e) {
      reportError('Erreur lors de la suppression', e)
      return false
    }
  }

  async function preview(id: string): Promise<string | null> {
    error.value = null
    try {
      return await ipcInvoke<string>(
        'administrative-documents:preview', { docId: id }, { silent: true },
      )
    } catch (e) {
      reportError('Erreur lors de l\'aperçu', e)
      return null
    }
  }

  async function downloadPdf(id: string): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('administrative-documents:export-pdf', { docId: id }, { silent: true })
      ElMessage.success('Fichier enregistré')
      return true
    } catch (e) {
      reportError('Erreur lors du téléchargement', e)
      return false
    }
  }

  function selectDocument(doc: AdministrativeDocumentDTO | null): void {
    selectedDocument.value = doc
  }

  return {
    types,
    documents,
    selectedDocument,
    loading,
    error,
    fetchTypes,
    fetchDocuments,
    getDocument,
    createDocument,
    updateDocument,
    signDocument,
    deleteDocument,
    preview,
    downloadPdf,
    selectDocument,
  }
}
