<template>
  <div class="cde-documents-vierges-view cde">
    <h1 class="cde-documents-vierges-view__title">Documents Vierges</h1>

    <!-- Toolbar : filtres + action principale -->
    <div class="cde-toolbar cde-documents-vierges-view__toolbar">
      <div class="cde-filters">
        <div class="cde-filter cde-documents-vierges-view__filter">
          <span class="cde-filter__label">Type</span>
          <el-select
            v-model="filterType"
            class="cde-documents-vierges-view__select"
            placeholder="Tous les types"
            clearable
            aria-label="Filtrer par type"
          >
            <el-option
              v-for="t in types"
              :key="t.id"
              :label="t.label"
              :value="t.code"
            />
          </el-select>
        </div>
        <div class="cde-filter cde-documents-vierges-view__filter">
          <span class="cde-filter__label">Statut</span>
          <el-select
            v-model="filterStatus"
            class="cde-documents-vierges-view__select"
            aria-label="Filtrer par statut"
          >
            <el-option label="Tous les statuts" value="all" />
            <el-option label="Brouillon" value="draft" />
            <el-option label="Signé" value="signed" />
          </el-select>
        </div>
        <div class="cde-filter cde-documents-vierges-view__filter cde-documents-vierges-view__filter--search">
          <span class="cde-filter__label">Recherche</span>
          <el-input
            v-model="searchText"
            class="cde-documents-vierges-view__search"
            placeholder="Objet ou numéro..."
            clearable
            aria-label="Rechercher un document"
          />
        </div>
      </div>
      <div class="cde-toolbar__actions">
        <el-button type="primary" :icon="Plus" @click="showTypeDialog = true">
          Nouveau document
        </el-button>
      </div>
    </div>

    <!-- Liste des documents -->
    <AdministrativeDocumentList
      :documents="filteredDocuments"
      :loading="loading"
      @open="openDocument"
      @preview="openPreview"
      @download="handleDownload"
      @sign="handleSignRow"
      @delete="onDelete"
    />

    <!-- Choix du type lors de la création -->
    <el-dialog
      v-model="showTypeDialog"
      title="Nouveau document"
      width="440px"
      :close-on-click-modal="false"
    >
      <el-form label-position="top">
        <el-form-item label="Type de document">
          <el-select v-model="selectedTypeId" placeholder="Sélectionner un type" style="width:100%">
            <el-option
              v-for="t in types"
              :key="t.id"
              :label="t.label"
              :value="t.code"
            />
            <el-option label="Autre" :value="AUTRE_TYPE_VALUE" />
          </el-select>
          <el-input
            v-if="isCreationAutre"
            v-model="creationSubject"
            class="cde-documents-vierges-view__autre-subject"
            placeholder="Objet du document"
            maxlength="200"
            aria-label="Objet du document"
          />
        </el-form-item>
      </el-form>
      <p class="cde-documents-vierges-view__dialog-hint">
        <template v-if="isCreationAutre">
          Saisissez librement l'objet du document : aucun type prédéfini ne sera associé.
        </template>
        <template v-else>
          L'objet du document reprend le libellé du type choisi et pourra être saisi librement dans le formulaire.
        </template>
      </p>
      <template #footer>
        <el-button @click="showTypeDialog = false">Annuler</el-button>
        <el-button
          type="primary"
          :disabled="!canCreateDocument"
          @click="handleConfirmType"
        >
          Créer
        </el-button>
      </template>
    </el-dialog>

    <!-- Aperçu HTML / PDF -->
    <HtmlPreviewDialog
      ref="previewDialogRef"
      title="Aperçu du document"
      channel="administrative-documents:preview"
      download-channel="administrative-documents:export-pdf"
      :params="previewParams"
      @close="previewDoc = null"
    />

    <!-- Formulaire plein écran -->
    <template v-if="fullPageMode && selectedDocument">
      <div class="cde-documents-vierges-view__full-page">
        <div class="cde-documents-vierges-view__full-page-header">
          <div class="cde-documents-vierges-view__full-page-header-left">
            <el-button text @click="handleBackToList">
              <template #icon><ArrowLeft /></template>
              Retour à la liste
            </el-button>
            <el-button text @click="handleBackToList">
              <template #icon><Close /></template>
              Fermer
            </el-button>
          </div>
          <div class="cde-documents-vierges-view__full-page-header-right">
            <span class="cde-documents-vierges-view__doc-title">{{ selectedDocument.subject }}</span>
            <el-tag
              :type="selectedDocument.status === 'signed' ? 'success' : 'warning'"
              size="small"
              effect="light"
            >
              {{ selectedDocument.status === 'signed' ? 'Signé' : 'Brouillon' }}
            </el-tag>
          </div>
        </div>
        <div class="cde-documents-vierges-view__full-page-body">
          <AdministrativeDocumentForm
            :document="selectedDocument"
            :types="types"
            :readonly="selectedDocument.status === 'signed'"
            @save="handleSave"
            @sign="handleSign"
            @close="handleBackToList"
            @preview="openPreview(selectedDocument)"
            @download="handleDownload(selectedDocument)"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { Plus, ArrowLeft, Close } from '@element-plus/icons-vue'
import {
  useAdministrativeDocuments,
  type AdministrativeDocumentDTO,
  type UpdateAdministrativeDocumentInput,
} from '@/composables/useAdministrativeDocuments'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
import AdministrativeDocumentForm from '@/components/administration/AdministrativeDocumentForm.vue'
import AdministrativeDocumentList from './documentsVierges/AdministrativeDocumentList.vue'

const {
  types,
  documents,
  selectedDocument,
  loading,
  createDocument,
  updateDocument,
  signDocument,
  deleteDocument,
  downloadPdf,
  selectDocument,
  fetchTypes,
  fetchDocuments,
} = useAdministrativeDocuments()

const previewDoc = ref<AdministrativeDocumentDTO | null>(null)
const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const fullPageMode = ref(false)
const showTypeDialog = ref(false)
const selectedTypeId = ref<string | null>(null)
const creationSubject = ref('')

const AUTRE_TYPE_VALUE = '__autre__'

const isCreationAutre = computed(() => selectedTypeId.value === AUTRE_TYPE_VALUE)

const canCreateDocument = computed(() => {
  if (!selectedTypeId.value) return false
  if (isCreationAutre.value) return creationSubject.value.trim().length > 0
  return true
})

// Réinitialise la saisie libre dès que le choix de type change.
watch(selectedTypeId, () => {
  creationSubject.value = ''
})

// ─── Filters ──────────────────────────────────────────────────────────────────
const filterType = ref<string | null>(null)
const filterStatus = ref<'all' | 'draft' | 'signed'>('all')
const searchText = ref('')

const filteredDocuments = computed(() => {
  let result = documents.value
  if (filterType.value) {
    result = result.filter((d) => d.typeCode === filterType.value)
  }
  if (filterStatus.value !== 'all') {
    result = result.filter((d) => d.status === filterStatus.value)
  }
  const term = searchText.value.trim().toLowerCase()
  if (term) {
    result = result.filter((d) =>
      d.subject.toLowerCase().includes(term)
      || d.documentNumber.toLowerCase().includes(term),
    )
  }
  return result
})

const previewParams = computed(() => ({ docId: previewDoc.value?.id ?? '' }))

onMounted(async () => {
  await fetchTypes()
  await fetchDocuments()
})

async function handleConfirmType(): Promise<void> {
  if (!canCreateDocument.value) return
  if (isCreationAutre.value) {
    const subject = creationSubject.value.trim()
    if (!subject) return
    showTypeDialog.value = false
    const doc = await createDocument({
      typeCode: null,
      subject,
      bodyHtml: '',
    })
    selectedTypeId.value = null
    creationSubject.value = ''
    if (doc) {
      selectDocument(doc)
      fullPageMode.value = true
    }
    return
  }
  const type = types.value.find((t) => t.code === selectedTypeId.value)
  showTypeDialog.value = false
  const doc = await createDocument({
    typeCode: type?.code ?? null,
    subject: type?.label ?? 'Document vierge',
    bodyHtml: '',
  })
  selectedTypeId.value = null
  creationSubject.value = ''
  if (doc) {
    selectDocument(doc)
    fullPageMode.value = true
  }
}

function openDocument(doc: AdministrativeDocumentDTO): void {
  selectDocument(doc)
  fullPageMode.value = true
}

function openPreview(doc: AdministrativeDocumentDTO): void {
  previewDoc.value = doc
  nextTick(() => previewDialogRef.value?.open())
}

async function handleDownload(doc: AdministrativeDocumentDTO): Promise<void> {
  await downloadPdf(doc.id)
}

async function handleSave(payload: UpdateAdministrativeDocumentInput): Promise<void> {
  if (!selectedDocument.value) return
  const doc = await updateDocument(selectedDocument.value.id, payload)
  if (doc) selectDocument(doc)
}

async function handleSign(): Promise<void> {
  if (!selectedDocument.value) return
  const doc = await signDocument(selectedDocument.value.id)
  if (doc) {
    selectDocument(doc)
    fullPageMode.value = false
  }
}

async function handleSignRow(doc: AdministrativeDocumentDTO): Promise<void> {
  if (doc.status === 'signed') return
  try {
    await ElMessageBox.confirm(
      `Signer et verrouiller "${doc.subject}" ?`,
      'Signature',
      { type: 'warning', confirmButtonText: 'Signer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  await signDocument(doc.id)
}

async function onDelete(doc: AdministrativeDocumentDTO): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `Supprimer le document "${doc.subject}" ?`,
      'Confirmation',
      { type: 'warning', confirmButtonText: 'Supprimer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  const ok = await deleteDocument(doc.id)
  if (ok && selectedDocument.value?.id === doc.id) {
    selectedDocument.value = null
    fullPageMode.value = false
  }
}

function handleBackToList(): void {
  fullPageMode.value = false
  selectDocument(null)
}
</script>

<style scoped>
.cde-documents-vierges-view {
  padding: 8px 0;
  min-width: 0;
}

.cde-documents-vierges-view__title {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 650;
  line-height: 1.3;
  color: var(--cde-text);
}

.cde-documents-vierges-view__toolbar {
  align-items: flex-end;
  row-gap: 8px;
}

.cde-documents-vierges-view__toolbar .cde-filters {
  flex: 1 1 auto;
  align-items: flex-end;
  gap: 12px;
}

.cde-documents-vierges-view__filter {
  flex: 0 0 auto;
  min-width: 150px;
}

.cde-documents-vierges-view__filter--search {
  min-width: 220px;
}

.cde-documents-vierges-view__toolbar :deep(.cde-documents-vierges-view__select),
.cde-documents-vierges-view__toolbar :deep(.cde-documents-vierges-view__search) {
  width: 100%;
}

.cde-documents-vierges-view__dialog-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--cde-muted);
}

.cde-documents-vierges-view__autre-subject {
  width: 100%;
  margin-top: 8px;
}

/* Formulaire plein écran */
.cde-documents-vierges-view__full-page {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--cde-surface);
  display: flex;
  flex-direction: column;
}

.cde-documents-vierges-view__full-page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 24px;
  border-bottom: 1px solid var(--cde-border);
  background: var(--cde-surface);
  flex-shrink: 0;
}

.cde-documents-vierges-view__full-page-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cde-documents-vierges-view__full-page-header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cde-documents-vierges-view__doc-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--cde-text);
}

.cde-documents-vierges-view__full-page-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
</style>
