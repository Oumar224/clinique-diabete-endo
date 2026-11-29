import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'
import type {
  FormFieldSchema,
} from './useClinicalDocuments'

export type BlankFormCategory = 'fiche' | 'lettre' | 'ordonnance' | 'protocole'
export type BlankFormStatus = 'draft' | 'signed'
export type BlankFormFieldSchema = FormFieldSchema

export interface BlankFormSectionSchema {
  key: string
  title?: string
  fields: BlankFormFieldSchema[]
}

export interface FormSchema {
  sections: BlankFormSectionSchema[]
}

export interface BlankFormTemplateDto {
  id: string
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface BlankFormDocumentDto {
  id: string
  patientId: string
  templateId: string
  templateLabel?: string
  templateCode?: string
  formData: Record<string, unknown>
  status: BlankFormStatus
  signedAt?: string | null
  createdAt: string
  updatedAt: string
}

export function useBlankForms() {
  const templates = ref<BlankFormTemplateDto[]>([])
  const allTemplates = ref<BlankFormTemplateDto[]>([])
  const documents = ref<BlankFormDocumentDto[]>([])
  const selectedDocument = ref<BlankFormDocumentDto | null>(null)
  const loading = ref(false)
  const previewing = ref(false)
  const error = ref<string | null>(null)

  function reportError(prefix: string, e: unknown): string {
    const msg = (e as Error)?.message || prefix
    error.value = msg
    ElMessage.error(`${prefix} : ${msg}`)
    return msg
  }

  async function fetchTemplates(category?: BlankFormCategory): Promise<void> {
    loading.value = true
    error.value = null
    try {
      templates.value = category
        ? await ipcInvoke<BlankFormTemplateDto[]>('blank-forms:list-templates', { category }, { silent: true })
        : await ipcInvoke<BlankFormTemplateDto[]>('blank-forms:list-templates', undefined, { silent: true })
    } catch (e) {
      reportError('Erreur lors du chargement des modèles', e)
      templates.value = []
    } finally {
      loading.value = false
    }
  }

  async function fetchAllTemplates(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      allTemplates.value = await ipcInvoke<BlankFormTemplateDto[]>(
        'blank-forms:list-all-templates', undefined, { silent: true },
      )
    } catch (e) {
      reportError('Erreur lors du chargement des modèles', e)
      allTemplates.value = []
    } finally {
      loading.value = false
    }
  }

  async function fetchByPatient(patientId: string | number): Promise<void> {
    loading.value = true
    error.value = null
    const prevSelectedId = selectedDocument.value?.id
    try {
      documents.value = await ipcInvoke<BlankFormDocumentDto[]>(
        'blank-forms:list-by-patient', { patientId }, { silent: true },
      )
      selectedDocument.value = documents.value.find((d) => d.id === prevSelectedId) ?? null
    } catch (e) {
      reportError('Erreur lors du chargement des formulaires', e)
      documents.value = []
      selectedDocument.value = null
    } finally {
      loading.value = false
    }
  }

  async function createBlankForm(
    patientId: string | number,
    templateId: string,
    formData: Record<string, unknown> = {},
  ): Promise<BlankFormDocumentDto | null> {
    error.value = null
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>(
        'blank-forms:create',
        { patientId, templateId, formData },
        { silent: true },
      )
      documents.value.unshift(doc)
      selectedDocument.value = doc
      ElMessage.success('Formulaire créé')
      return doc
    } catch (e) {
      reportError('Erreur lors de la création du formulaire', e)
      return null
    }
  }

  async function updateFormData(id: string, formData: Record<string, unknown>): Promise<boolean> {
    error.value = null
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>(
        'blank-forms:update-data', { id, formData }, { silent: true },
      )
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = doc
      if (selectedDocument.value?.id === id) selectedDocument.value = doc
      ElMessage.success('Brouillon enregistré')
      return true
    } catch (e) {
      reportError('Erreur lors de l’enregistrement', e)
      return false
    }
  }

  async function signBlankForm(id: string): Promise<boolean> {
    error.value = null
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>('blank-forms:sign', { id }, { silent: true })
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = doc
      if (selectedDocument.value?.id === id) selectedDocument.value = doc
      ElMessage.success('Formulaire signé et verrouillé')
      return true
    } catch (e) {
      reportError('Erreur lors de la signature', e)
      return false
    }
  }

  async function deleteBlankForm(id: string): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('blank-forms:delete', { id }, { silent: true })
      documents.value = documents.value.filter((d) => d.id !== id)
      if (selectedDocument.value?.id === id) selectedDocument.value = null
      ElMessage.success('Formulaire supprimé')
      return true
    } catch (e) {
      reportError('Erreur lors de la suppression', e)
      return false
    }
  }

  async function preview(id: string): Promise<string | null> {
    error.value = null
    previewing.value = true
    try {
      return await ipcInvoke<string>('blank-forms:preview', { docId: id }, { silent: true })
    } catch (e) {
      reportError('Erreur lors de l’aperçu', e)
      return null
    } finally {
      previewing.value = false
    }
  }

  async function downloadPdf(id: string): Promise<string | null> {
    error.value = null
    try {
      const path = await ipcInvoke<string>(
        'blank-forms:export-pdf', { docId: id }, { silent: true },
      )
      ElMessage.success(`Fichier enregistré : ${path}`)
      return path
    } catch (e) {
      reportError('Erreur lors du téléchargement', e)
      return null
    }
  }

  async function createTemplate(dto: {
    code: string; label: string; description?: string | null
    category: BlankFormCategory; formSchema: FormSchema
  }): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('blank-forms:create-template', dto, { silent: true })
      await fetchTemplates()
      await fetchAllTemplates()
      ElMessage.success('Modèle créé')
      return true
    } catch (e) {
      reportError('Erreur lors de la création du modèle', e)
      return false
    }
  }

  async function updateTemplate(dto: {
    id: string; label?: string; description?: string | null
    category?: BlankFormCategory; formSchema?: FormSchema; active?: boolean
  }): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('blank-forms:update-template', dto, { silent: true })
      await fetchTemplates()
      await fetchAllTemplates()
      ElMessage.success('Modèle modifié')
      return true
    } catch (e) {
      reportError('Erreur lors de la modification du modèle', e)
      return false
    }
  }

  async function deleteTemplate(id: string): Promise<boolean> {
    error.value = null
    try {
      await ipcInvoke('blank-forms:delete-template', { id }, { silent: true })
      await fetchTemplates()
      await fetchAllTemplates()
      ElMessage.success('Modèle supprimé')
      return true
    } catch (e) {
      reportError('Erreur lors de la suppression du modèle', e)
      return false
    }
  }

  function getTemplate(id: string): BlankFormTemplateDto | undefined {
    return templates.value.find((t) => t.id === id) ?? allTemplates.value.find((t) => t.id === id)
  }

  function selectDocument(doc: BlankFormDocumentDto | null) {
    error.value = null
    selectedDocument.value = doc
  }

  return {
    templates, allTemplates, documents, selectedDocument, loading, previewing, error,
    fetchTemplates, fetchAllTemplates, fetchByPatient, createBlankForm,
    updateFormData, signBlankForm, deleteBlankForm, preview, downloadPdf,
    createTemplate, updateTemplate, deleteTemplate, getTemplate, selectDocument,
  }
}
