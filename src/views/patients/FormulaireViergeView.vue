<template>
  <div class="cde-blank-forms-view cde" v-loading="loading">
    <PatientPageToolbar>
      <el-button type="primary" icon="Plus" @click="showPicker = true">Nouveau formulaire</el-button>
    </PatientPageToolbar>

    <div class="cde-toolbar cde-blank-forms-view__toolbar">
      <div class="cde-filters">
        <div class="cde-filter">
          <span class="cde-filter__label">Type</span>
          <el-select v-model="filterCategory" placeholder="Tous les types" clearable class="cde-toolbar__select">
            <el-option v-for="cat in CATEGORIES" :key="cat.value" :label="cat.label" :value="cat.value" />
          </el-select>
        </div>
        <div class="cde-filter">
          <span class="cde-filter__label">Statut</span>
          <el-select v-model="filterStatus" placeholder="Tous les statuts" clearable class="cde-toolbar__select">
            <el-option label="Brouillon" value="draft" />
            <el-option label="Signé" value="signed" />
          </el-select>
        </div>
        <div class="cde-filter">
          <span class="cde-filter__label">Recherche</span>
          <el-input v-model="search" placeholder="Rechercher un formulaire…" clearable />
        </div>
      </div>
    </div>

    <div class="cde-table-card">
      <el-table :data="filteredDocuments" style="width:100%" size="small" v-loading="loading">
        <el-table-column label="Titre" min-width="260">
          <template #default="{ row }">
            <span class="cde-blank-forms-view__title">{{ row.templateLabel || row.templateCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Type" width="130">
          <template #default="{ row }">{{ categoryLabel(row.templateCode) }}</template>
        </el-table-column>
        <el-table-column label="Date" width="150">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="Statut" width="100" align="center">
          <template #default="{ row }">
            <span class="cde-badge" :class="row.status === 'signed' ? 'cde-badge--success' : 'cde-badge--info'">
              {{ row.status === 'signed' ? 'Signé' : 'Brouillon' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="Actions" width="230" align="center">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openDocument(row)">Ouvrir</el-button>
            <el-button size="small" text @click="openPreview(row)">Aperçu PDF</el-button>
            <el-button size="small" text @click="downloadPdfFile(row.id)">Télécharger PDF</el-button>
            <el-button
              v-if="row.status !== 'signed'"
              size="small"
              text
              type="success"
              @click="signDocument(row)"
            >Signer / verrouiller</el-button>
            <el-button
              size="small"
              text
              type="danger"
              :disabled="row.status === 'signed'"
              @click="deleteDocument(row)"
            >Supprimer</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <div class="cde-blank-forms-view__empty">Aucun formulaire pour ce patient</div>
        </template>
      </el-table>
    </div>

    <TemplatePickerDialog
      :visible="showPicker"
      :templates="templates"
      @update:visible="showPicker = $event"
      @select="handleTemplateSelected"
    />

    <HtmlPreviewDialog
      ref="previewDialogRef"
      :title="previewTitle"
      :channel="previewChannels.channel"
      :download-channel="previewChannels.downloadChannel"
      :params="previewParams"
      :orientation="previewOrientation"
      @close="previewDoc = null"
    />

    <template v-if="fullPageMode && selectedDocument">
      <div class="cde-blank-forms-view__full-page">
        <div class="cde-blank-forms-view__full-page-header">
          <el-button text @click="closeForm">Retour à la liste</el-button>
          <span class="cde-blank-forms-view__full-page-title">
            {{ selectedDocument.templateLabel || 'Formulaire' }}
          </span>
        </div>
        <div class="cde-blank-forms-view__full-page-body">
          <BlankFormForm
            ref="blankFormRef"
            :document="selectedDocument"
            :template="selectedTemplate"
            :readonly="selectedDocument.status === 'signed'"
            @save="handleSave"
            @sign="handleSign"
            @close="closeForm"
            @preview="openPreview(selectedDocument)"
            @download="downloadPdfFile(selectedDocument!.id)"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onErrorCaptured, onMounted, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePatientContext } from '@/composables/usePatientContext'
import {
  useBlankForms,
  type BlankFormCategory,
  type BlankFormDocumentDto,
} from '@/composables/useBlankForms'
import TemplatePickerDialog from '@/components/patients/TemplatePickerDialog.vue'
import PatientPageToolbar from '@/components/patients/PatientPageToolbar.vue'
import BlankFormForm from '@/components/patients/BlankFormForm.vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'

const route = useRoute()
const { activePatient } = usePatientContext()
const {
  templates, documents, selectedDocument, loading,
  fetchTemplates, fetchAllTemplates, fetchByPatient, createBlankForm, updateFormData,
  signBlankForm, deleteBlankForm, downloadPdf, getTemplate, selectDocument,
} = useBlankForms()

const CATEGORIES = [
  { label: 'Fiches', value: 'fiche' },
  { label: 'Lettres', value: 'lettre' },
  { label: 'Ordonnances', value: 'ordonnance' },
  { label: 'Protocoles', value: 'protocole' },
]

const showPicker = ref(false)
const fullPageMode = ref(false)
const filterCategory = ref<BlankFormCategory | null>(null)
const filterStatus = ref<'draft' | 'signed' | null>(null)
const search = ref('')
const previewDoc = ref<BlankFormDocumentDto | null>(null)
const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const blankFormRef = ref<InstanceType<typeof BlankFormForm> | null>(null)

const previewChannels = {
  channel: 'blank-forms:preview',
  downloadChannel: 'blank-forms:export-pdf',
}

const patientId = computed(() => {
  const fromContext = activePatient.value?.id
  if (fromContext != null) return Number(fromContext)
  return Number(route.params.id)
})

const filteredDocuments = computed(() => {
  let result = documents.value
  if (filterCategory.value) {
    result = result.filter((doc) => {
      const template = getTemplate(doc.templateId)
      return template?.category === filterCategory.value
    })
  }
  if (filterStatus.value) result = result.filter((doc) => doc.status === filterStatus.value)
  const needle = search.value.trim().toLowerCase()
  if (needle) {
    result = result.filter((doc) =>
      (doc.templateLabel ?? '').toLowerCase().includes(needle) ||
      (doc.templateCode ?? '').toLowerCase().includes(needle),
    )
  }
  return result
})

const selectedTemplate = computed(() =>
  selectedDocument.value ? (getTemplate(selectedDocument.value.templateId) ?? null) : null,
)

const previewTitle = computed(() => previewDoc.value?.templateLabel || 'Aperçu du formulaire')
const previewParams = computed(() => previewDoc.value ? { docId: previewDoc.value.id } : {})
const previewOrientation = computed(() => {
  const template = previewDoc.value ? getTemplate(previewDoc.value.templateId) : null
  return template?.category === 'ordonnance' || template?.category === 'protocole'
    ? 'landscape'
    : 'portrait'
})

function categoryLabel(code?: string): string {
  if (!code) return '—'
  const map: Record<string, string> = {
    fiche: 'Fiche', lettre: 'Lettre', ordonnance: 'Ordonnance', protocole: 'Protocole',
  }
  const category = templates.value.find((t) => t.code === code)?.category ?? ''
  return map[category] ?? category ?? '—'
}

function formatDate(value: string): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR')
}

onMounted(async () => {
  // All three loads are independent. `fetchAllTemplates` also loads inactive
  // templates, so documents created from a since-deactivated model stay usable.
  await Promise.all([
    fetchTemplates(),
    fetchAllTemplates(),
    fetchByPatient(patientId.value),
  ])
})

onErrorCaptured((e) => {
  // Returning true lets the error continue to the global handler; the toast
  // only adds context. Tolerate non-Error throws (strings, objects, null).
  const message = (e as { message?: string })?.message || String(e)
  ElMessage.error(`Erreur dans les formulaires vierges : ${message}`)
  return true
})

async function handleTemplateSelected(code: string): Promise<void> {
  showPicker.value = false
  const template = templates.value.find((t) => t.code === code)
  if (!template) return
  const doc = await createBlankForm(patientId.value, template.id, {})
  if (doc) fullPageMode.value = true
}

function openDocument(doc: BlankFormDocumentDto): void {
  selectDocument(doc)
  fullPageMode.value = true
}

function openPreview(doc: BlankFormDocumentDto): void {
  previewDoc.value = doc
  nextTick(() => previewDialogRef.value?.open())
}

function downloadPdfFile(id: string): Promise<void> {
  return downloadPdf(id).then(() => undefined)
}

function closeForm(): void {
  fullPageMode.value = false
  selectDocument(null)
}

async function handleSave(formData: Record<string, unknown>): Promise<void> {
  if (!selectedDocument.value) return
  const ok = await updateFormData(selectedDocument.value.id, formData)
  if (!ok) blankFormRef.value?.releaseSaving?.()
}

async function handleSign(formData: Record<string, unknown>): Promise<void> {
  if (!selectedDocument.value) return
  // Persist the latest edits BEFORE signing: the backend signs atomically and
  // rejects updates to a no-longer-draft document, so a concurrent save would
  // silently drop the user's last changes.
  const saved = await updateFormData(selectedDocument.value.id, formData)
  if (!saved) {
    blankFormRef.value?.releaseSaving?.()
    return
  }
  const ok = await signBlankForm(selectedDocument.value.id)
  if (ok) {
    closeForm()
  } else {
    blankFormRef.value?.releaseSaving?.()
  }
}

async function signDocument(doc: BlankFormDocumentDto): Promise<void> {
  if (doc.status === 'signed') return
  try {
    await ElMessageBox.confirm(
      `Signer et verrouiller "${doc.templateLabel}" ?`,
      'Signature',
      { type: 'warning', confirmButtonText: 'Signer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  await signBlankForm(doc.id)
}

async function deleteDocument(doc: BlankFormDocumentDto): Promise<void> {
  if (doc.status === 'signed') return
  try {
    await ElMessageBox.confirm(
      `Supprimer le formulaire "${doc.templateLabel}" ?`,
      'Confirmation',
      { type: 'warning', confirmButtonText: 'Supprimer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  await deleteBlankForm(doc.id)
}
</script>

<style scoped>
.cde-blank-forms-view { padding: 8px 0; }
.cde-blank-forms-view__toolbar { align-items: flex-end; row-gap: 8px; }
.cde-blank-forms-view__empty { width: 100%; padding: 16px; color: var(--cde-muted); font-size: 12px; }
.cde-blank-forms-view__title { font-weight: 600; font-size: 13px; }
.cde-blank-forms-view__full-page {
  position: fixed; inset: 0; z-index: 100;
  display: flex; flex-direction: column;
  background: var(--cde-surface);
}
.cde-blank-forms-view__full-page-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 24px; border-bottom: 1px solid var(--cde-border); flex-shrink: 0;
}
.cde-blank-forms-view__full-page-title { font-size: 15px; font-weight: 600; }
.cde-blank-forms-view__full-page-body { flex: 1; min-height: 0; overflow-y: auto; }
</style>
