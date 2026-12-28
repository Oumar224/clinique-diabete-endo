<template>
  <div class="clinical-form" :class="{ 'clinical-form--fullpage': hideHeader }">
    <!-- Widget « formulaire complet » (Lot 1-bis) : le formulaire dédié garde
         son en-tête, ses actions et sa logique ; le moteur relaie les événements. -->
    <component
      :is="standaloneWidget.component"
      v-if="standaloneWidget"
      v-bind="standaloneSection?.props ?? {}"
      :data="formData"
      @update:model-value="mergeFormData"
      @save="$emit('save', $event)"
      @sign="$emit('sign')"
      @close="$emit('close')"
    />

    <template v-else>
    <!-- Same header/actions contract as CrhDiabeteForm / CrcDiabeteForm -->
    <div v-if="!hideHeader" class="clinical-form__header">
      <div class="clinical-form__header-left">
        <div class="clinical-form__title-icon">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <rect x="1.5" y="3.5" width="15" height="11" rx="1.5" stroke="currentColor" stroke-width="1" fill="currentColor" fill-opacity="0.08" />
            <path d="M5.5 7H12.5" stroke="currentColor" stroke-width="1" stroke-linecap="round" />
            <path d="M5.5 9.5H10.5" stroke="currentColor" stroke-width="1" stroke-linecap="round" />
          </svg>
        </div>
        <div class="clinical-form__title-group">
          <h3 class="clinical-form__title">{{ formTitle }}</h3>
          <span class="clinical-form__subtitle">Formulaire dynamique</span>
        </div>
        <el-tag :type="resigning ? 'success' : 'warning'" size="small" effect="light">
          {{ resigning ? 'Signé' : 'Brouillon' }}
        </el-tag>
      </div>
      <div class="clinical-form__header-actions">
        <el-button text size="small" @click="$emit('close')">Fermer</el-button>
      </div>
    </div>

    <DossierPatientHeader
      :contact-display="contactDisplay"
      :admission="formData.admission ?? {}"
      :prominent="hideHeader"
    />

    <el-tabs v-model="activeTab" type="border-card" class="clinical-form__tabs">
      <el-tab-pane
        v-for="tab in displayTabs"
        :key="tab.key"
        :name="tab.key"
      >
        <template #label>
          <span class="tab-label">
            <span v-if="tab.icon" class="tab-label__icon">{{ tab.icon }}</span>
            <span>{{ tab.title }}</span>
          </span>
        </template>

        <!-- Registered composite widget: render the existing CRH/CRC tab via an adapter. -->
        <component
          v-if="getClinicalWidget(tab.section.widget)"
          :is="getClinicalWidget(tab.section.widget)!.component"
          v-bind="tab.section.props ?? {}"
          :data="widgetData(getClinicalWidget(tab.section.widget)!, tab.section)"
          @update:model-value="mergeFormData"
          @save="$emit('save', $event)"
          @sign="$emit('sign')"
          @close="$emit('close')"
        />

        <!-- Standard / custom fields rendered by the single dynamic renderer. -->
        <section v-else class="clinical-form__section">
          <h4 v-if="tab.section.title" class="clinical-form__section-title">{{ tab.section.title }}</h4>
          <DynamicFormRenderer
            :ref="el => registerRenderer(tab.section.key, el)"
            :schema="tab.section.fields ?? []"
            :model-value="formData"
            :disabled="readonly"
            @update:model-value="mergeFormData"
          />
        </section>
      </el-tab-pane>
    </el-tabs>

    <div class="clinical-form__footer">
      <div class="clinical-form__footer-left">
        <span v-if="draftStatus" class="clinical-form__draft-status">{{ draftStatus }}</span>
      </div>
      <div class="clinical-form__footer-right">
        <el-button size="default" @click="handlePreview">Prévisualisation</el-button>
        <el-button :loading="pdfLoading" size="default" @click="handleExportPdf">Télécharger PDF</el-button>
        <el-button
          :loading="saving"
          :disabled="readonly || saving || signing"
          size="default"
          @click="handleSaveDraft"
        >
          Enregistrer Brouillon
        </el-button>
        <el-button
          v-if="!readonly"
          type="primary"
          :loading="signing"
          :disabled="saving || signing"
          size="default"
          @click="handleSign"
        >
          {{ resigning ? 'Resigner' : 'Signer' }}
        </el-button>
      </div>
    </div>

    <HtmlPreviewDialog
      ref="previewDialogRef"
      :title="`Aperçu — ${formTitle}`"
      channel="clinical-documents:preview"
      download-channel="clinical-documents:export-pdf"
      :params="previewParams"
    />

    <ParameterHistoryDialog
      v-model="historyDialogOpen"
      :title="historyDialogTitle"
      :path="historyDialogPath"
      :loading="historyLoading"
      :entries="historyEntries"
    />

    <ParameterMultiHistoryDialog
      v-model="multiHistoryDialogOpen"
      :title="multiHistoryTitle"
      :series="multiHistorySeries"
      :loading="multiHistoryLoading"
    />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, provide, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'
import { usePatientContext } from '@/composables/usePatientContext'
import { resolveClinicalSchema, useClinicalFormSchema } from '@/composables/useClinicalFormSchema'
import type { ClinicalDocumentTypeDTO } from '@/composables/useClinicalDocuments'
import type {
  ClinicalFormSchemaInput,
  ClinicalFormSection,
  ResolvedClinicalFormSchema,
} from '@/utils/clinicalFormSchema'
import type { ClinicalWidgetDefinition } from './form-widgets/registry'
import { getClinicalWidget } from './form-widgets/registry'
import {
  collectProtocoleDoseColumns,
  isProtocoleInsulineCode,
  snapshotProtocoleGrid,
  propagateProtocoleGrid,
  type ProtocoleDoseColumns,
  type ProtocoleGridSnapshot,
} from '@/utils/protocole-insuline-calc'
import { ClinicalWidgetContextKey, type ClinicalWidgetContext } from './form-widgets/context'
import DynamicFormRenderer from './DynamicFormRenderer.vue'
import DossierPatientHeader from './DossierPatientHeader.vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
import ParameterHistoryDialog from './ParameterHistoryDialog.vue'
import ParameterMultiHistoryDialog, { type MultiHistorySeries } from './ParameterMultiHistoryDialog.vue'
import { fetchParameterHistory, fetchParametersHistory, type ParameterHistoryEntry } from '@/composables/useParameterHistory'
import { getParameterMeta, getFieldValue, PARAMETER_GROUPS, type ParameterGroupKey } from '@/utils/parameter-history'
import { normalizeClinicalFormData } from '@/utils/clinicalFormDefaults'

const props = defineProps<{
  modelValue: Record<string, any>
  readonly: boolean
  contactId?: string | null
  contactDisplay?: string | null
  documentId?: string | null
  documentCreatedAt?: string | null
  resigning?: boolean
  hideHeader?: boolean
  documentType?: ClinicalDocumentTypeDTO | null
  /** Already-normalized or legacy schema. Defaults to `documentType.formSchema`. */
  schema?: ClinicalFormSchemaInput
  /** Full list of document types, used to resolve `extends`. */
  types?: ClinicalDocumentTypeDTO[] | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, any>]
  save: [formData: Record<string, any>]
  sign: []
  close: []
}>()

const { activePatient, age } = usePatientContext()
const { load: loadDocumentTypes } = useClinicalFormSchema()

// ─── Resolved schema ────────────────────────────────────────────────────────
const localTypes = ref<ClinicalDocumentTypeDTO[]>([])
const resolved = computed<ResolvedClinicalFormSchema>(() =>
  resolveClinicalSchema(
    props.schema ?? props.documentType?.formSchema ?? [],
    props.types?.length ? props.types : localTypes.value,
  ),
)

const visibleTabs = computed(() => resolved.value.tabs)
/** Navigation = une entrée par section existante, libellée avec son titre. */
const displayTabs = computed(() =>
  visibleTabs.value.flatMap((tab) => {
    const sections = tab.sections ?? []
    if (sections.length <= 1) {
      const section = sections[0]
      if (!section) return []
      return [{
        key: tab.key,
        title: section.title || tab.title || tab.key,
        icon: tab.icon,
        section,
      }]
    }
    return sections.map((section, index) => ({
      key: section.key || `${tab.key}-${index}`,
      title: section.title || tab.title || section.key || '',
      icon: tab.icon,
      section,
    }))
  }),
)
const formTitle = computed(() => props.documentType?.label || 'Document clinique')

/** Schéma « formulaire complet » : une seule section avec un widget standalone. */
const standaloneSection = computed<ClinicalFormSection | null>(() => {
  const tabs = visibleTabs.value
  if (tabs.length !== 1) return null
  const sections = tabs[0].sections ?? []
  if (sections.length !== 1) return null
  const def = getClinicalWidget(sections[0].widget)
  return def?.standalone ? sections[0] : null
})
const standaloneWidget = computed<ClinicalWidgetDefinition | null>(() => {
  if (!standaloneSection.value) return null
  return getClinicalWidget(standaloneSection.value.widget) ?? null
})
const activeTab = ref('')

watch(displayTabs, (tabs) => {
  if (!tabs.some(t => t.key === activeTab.value)) {
    activeTab.value = tabs[0]?.key ?? ''
  }
}, { immediate: true })

// ─── Form data (v-model contract) ──────────────────────────────────────────
const documentCode = computed(() => props.documentType?.code ?? '')
const formData = ref<Record<string, any>>(normalizeClinicalFormData(documentCode.value, props.modelValue))
let lastSnapshot: string | null = null

// ─── Protocoles insulinothérapie : facteur de pondération ─────────────────
const isProtocoleInsuline = computed(() => isProtocoleInsulineCode(props.documentType?.code))
const protocoleDoseColumns = computed<ProtocoleDoseColumns>(() =>
  collectProtocoleDoseColumns(
    resolved.value.tabs.flatMap(tab => tab.sections).flatMap(section => section.fields ?? []),
  ),
)
let protocoleSnapshot: ProtocoleGridSnapshot | null = null

function resetProtocoleSnapshot(): void {
  protocoleSnapshot = isProtocoleInsuline.value
    ? snapshotProtocoleGrid(formData.value, protocoleDoseColumns.value)
    : null
}

function applyProtocolePropagation(): void {
  if (!isProtocoleInsuline.value) return
  const columns = protocoleDoseColumns.value
  if (Object.keys(columns).length === 0) return
  if (!protocoleSnapshot) {
    protocoleSnapshot = snapshotProtocoleGrid(formData.value, columns)
    return
  }
  propagateProtocoleGrid(formData.value, columns, protocoleSnapshot)
  protocoleSnapshot = snapshotProtocoleGrid(formData.value, columns)
}

watch([isProtocoleInsuline, protocoleDoseColumns], () => {
  resetProtocoleSnapshot()
}, { immediate: true })

watch(formData, (val) => {
  applyProtocolePropagation()
  const snapshot = JSON.stringify(val)
  if (snapshot === lastSnapshot) return
  lastSnapshot = snapshot
  emit('update:modelValue', { ...val })
}, { deep: true })

watch(
  () => props.modelValue,
  (val) => {
    if (!val) return
    const normalized = normalizeClinicalFormData(documentCode.value, val)
    const snapshot = JSON.stringify(normalized)
    if (snapshot === lastSnapshot) return
    lastSnapshot = snapshot
    formData.value = normalized
    resetProtocoleSnapshot()
  },
  { deep: true, immediate: true },
)

watch(documentCode, (code) => {
  formData.value = normalizeClinicalFormData(code, formData.value)
})

function mergeFormData(value: Record<string, any>): void {
  for (const [key, fieldValue] of Object.entries(value ?? {})) {
    formData.value[key] = fieldValue
  }
}

// ─── Widget context (adapters stay thin) ───────────────────────────────────
const draftStatus = ref('')
const fieldMeta = computed<Record<string, string>>(() => {
  const champs = formData.value.meta?.champs
  const out: Record<string, string> = {}
  if (champs) {
    for (const [path, entry] of Object.entries(champs)) {
      if (entry && (entry as any).updatedAt) out[path] = (entry as any).updatedAt
    }
  }
  return out
})

// ─── History dialogs (same contract as CrhDiabeteForm/CrcDiabeteForm) ─────
const historyDocumentCodes = computed(() => (documentCode.value ? [documentCode.value] : []))
const historyPrefix = computed(() => (documentCode.value.startsWith('CRC_') ? 'CRC' : 'CRH'))

const historyDialogOpen = ref(false)
const historyDialogTitle = ref('')
const historyDialogPath = ref('')
const historyLoading = ref(false)
const historyEntries = ref<ParameterHistoryEntry[]>([])

function currentEntriesForPath(path: string): ParameterHistoryEntry[] {
  const meta = getParameterMeta(path)
  if (!meta) return []
  const raw = meta.extract
    ? meta.extract(formData.value as unknown as Record<string, any>)
    : getFieldValue(formData.value, path)
  const now = new Date().toISOString()
  if (Array.isArray(raw)) {
    return (raw as Array<{ date: string; value: unknown }>)
      .filter((e) => e && e.value != null && e.value !== '')
      .map((e) => ({
        date: e.date || now,
        documentId: 'current',
        documentLabel: 'Document actuel',
        status: 'draft' as const,
        value: e.value,
      }))
  }
  if (raw == null || raw === '') return []
  return [{ date: now, documentId: 'current', documentLabel: 'Document actuel', status: 'draft' as const, value: raw }]
}

function mergeWithCurrentEntries(path: string, archived: ParameterHistoryEntry[]): ParameterHistoryEntry[] {
  const current = currentEntriesForPath(path)
  if (!current.length) return archived
  const seen = new Set(archived.map((e) => `${e.date}|${String(e.value)}|${e.documentId}`))
  const extra = current.filter((e) => !seen.has(`${e.date}|${String(e.value)}|${e.documentId}`))
  return [...extra, ...archived].sort((a, b) => b.date.localeCompare(a.date))
}

async function openParameterHistory(path: string): Promise<void> {
  if (!path || !getParameterMeta(path)) return
  historyDialogTitle.value = `Historique — ${getParameterMeta(path)?.label ?? path}`
  historyDialogPath.value = path
  historyDialogOpen.value = true
  historyLoading.value = true
  historyEntries.value = []
  try {
    const entries = await fetchParameterHistory(activePatient.value?.id, historyDocumentCodes.value, path)
    if (historyDialogPath.value !== path) return
    historyEntries.value = mergeWithCurrentEntries(path, entries)
  } catch {
    historyDialogOpen.value = false
  } finally {
    if (historyDialogPath.value === path) historyLoading.value = false
  }
}

const MULTI_GROUP_TITLES: Record<ParameterGroupKey, string> = {
  vitals: 'Vitaux',
  glasgow: 'Glasgow',
  douleur: 'Douleur',
  ficheTabac: 'Tabac',
  ficheSubstance: 'Substance',
  traitementMeds: 'Traitement – Médicaments',
  traitementHabituel: 'Traitement habituel',
  surveillance: 'Surveillance glycémique',
  obesiteEvolution: 'Évolution pondérale',
  obesiteSuivi: 'Suivi obésité',
  equilibreGesta: 'Équilibre glycémique (grossesse)',
  insulinotherapieGesta: 'Insulinothérapie (grossesse)',
  conclusionGesta: 'Conclusion (grossesse)',
}

const multiHistoryDialogOpen = ref(false)
const multiHistoryTitle = ref('')
const multiHistorySeries = ref<MultiHistorySeries[]>([])
const multiHistoryLoading = ref(false)
let multiHistoryRequestId = 0

function extractUnit(label: string): string | undefined {
  const match = label.match(/\(([^)]+)\)\s*$/)
  return match ? match[1].trim() : undefined
}

async function openMultiHistory(group: string): Promise<void> {
  if (!(group in PARAMETER_GROUPS)) return
  const key = group as ParameterGroupKey
  const paths = PARAMETER_GROUPS[key]
  const requestId = ++multiHistoryRequestId
  multiHistoryTitle.value = `Historique ${historyPrefix.value} — ${MULTI_GROUP_TITLES[key]}`
  multiHistorySeries.value = []
  multiHistoryDialogOpen.value = true
  multiHistoryLoading.value = true
  try {
    const byPath = await fetchParametersHistory(activePatient.value?.id, historyDocumentCodes.value, paths)
    if (requestId !== multiHistoryRequestId) return
    multiHistorySeries.value = paths.map((path) => {
      const meta = getParameterMeta(path)
      const label = meta?.label ?? path
      return {
        path,
        label,
        unit: extractUnit(label),
        entries: mergeWithCurrentEntries(path, byPath[path] ?? []),
      }
    })
  } catch {
    if (requestId !== multiHistoryRequestId) return
    multiHistoryDialogOpen.value = false
  } finally {
    if (requestId === multiHistoryRequestId) multiHistoryLoading.value = false
  }
}

const widgetContext: ClinicalWidgetContext = reactive({
  get formData() { return formData.value },
  get readonly() { return props.readonly },
  get fieldMeta() { return fieldMeta.value },
  get patientId() { return activePatient.value?.id ?? null },
  get age() { return age.value },
  get sexe() { return activePatient.value?.civilite === 'M' ? 'M' : activePatient.value?.civilite ? 'F' : null },
  get documentId() { return props.documentId ?? null },
  get contactId() { return props.contactId ?? null },
  get contactDisplay() { return props.contactDisplay ?? null },
  get documentCreatedAt() { return props.documentCreatedAt ?? null },
  get resigning() { return Boolean(props.resigning) },
  get hideHeader() { return Boolean(props.hideHeader) },
  notifyChange: () => { draftStatus.value = 'Modifications non enregistrées...' },
  openHistory: (path: string) => { void openParameterHistory(path) },
  openMultiHistory: (group: string) => { void openMultiHistory(group) },
})
provide(ClinicalWidgetContextKey, widgetContext)

function widgetData(definition: ClinicalWidgetDefinition, section: ClinicalFormSection): any {
  const override = section.props?.dataKey
  const key = typeof override === 'string' ? override : definition.dataKey
  if (!key) return formData.value
  const mustBeArray = key === 'ordonnanceSortie' || key === 'annexe'
  const current = formData.value[key]
  if (mustBeArray ? !Array.isArray(current) : (current === undefined || current === null || typeof current !== 'object' || Array.isArray(current))) {
    formData.value[key] = mustBeArray ? [] : {}
  }
  return formData.value[key]
}

// ─── Validation / actions ──────────────────────────────────────────────────
const renderers = ref<Record<string, any>>({})
const saving = ref(false)
const signing = ref(false)
const pdfLoading = ref(false)

function registerRenderer(key: string, el: any): void {
  if (el) renderers.value[key] = el
  else delete renderers.value[key]
}

async function validateForm(): Promise<boolean> {
  const results = await Promise.all(
    Object.values(renderers.value).map(r => r?.validate?.() ?? true),
  )
  return results.every(Boolean)
}

function snapshot(): Record<string, any> {
  return JSON.parse(JSON.stringify(formData.value))
}

async function handleSaveDraft(): Promise<void> {
  if (!await validateForm()) {
    ElMessage.warning('Veuillez corriger les erreurs avant d\'enregistrer.')
    return
  }
  saving.value = true
  emit('save', snapshot())
  await nextTick()
  saving.value = false
  draftStatus.value = ''
}

async function handleSign(): Promise<void> {
  if (!await validateForm()) {
    ElMessage.warning('Veuillez corriger les erreurs avant de signer.')
    return
  }
  const resigning = Boolean(props.resigning)
  try {
    await ElMessageBox.confirm(
      resigning
        ? 'Resigner ce document ? L\'ancienne signature sera écrasée.'
        : 'Êtes-vous sûr de vouloir signer ce document ?',
      resigning ? 'Re-signature' : 'Confirmation de signature',
      { confirmButtonText: resigning ? 'Resigner' : 'Signer', cancelButtonText: 'Annuler', type: 'warning' },
    )
  } catch {
    return
  }
  signing.value = true
  emit('save', snapshot())
  await nextTick()
  emit('sign')
  signing.value = false
  draftStatus.value = ''
}

const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const previewParams = computed(() => props.documentId ? { docId: props.documentId } : {})

function handlePreview(): void {
  previewDialogRef.value?.open()
}

async function handleExportPdf(): Promise<void> {
  if (!props.documentId) return
  pdfLoading.value = true
  try {
    const saved = await ipcInvoke<string>('clinical-documents:export-pdf', { docId: props.documentId })
    ElMessage.success(`Fichier enregistré : ${saved}`)
  } catch {
    // ipcInvoke already surfaces the error toast
  } finally {
    pdfLoading.value = false
  }
}

onMounted(async () => {
  if (!props.types?.length) {
    // Best-effort: inheritance also resolves from an explicitly provided
    // `schema`/`types`. Errors are surfaced by the composable.
    const loaded = await loadDocumentTypes()
    localTypes.value = Array.isArray(loaded) ? loaded : []
  }
})
</script>

<style scoped lang="scss">
.clinical-form {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  overflow: hidden;
  min-width: 0;
}

.clinical-form__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--cde-border);
  background: var(--cd-white);
  flex-shrink: 0;
}

.clinical-form__header-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}

.clinical-form__title-icon {
  display: flex;
  align-items: center;
  color: var(--cd-primary);
  opacity: 0.7;
}

.clinical-form__title-group {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.clinical-form__title {
  font-size: 15px;
  font-weight: 700;
  color: var(--cd-gray-900);
  margin: 0;
  line-height: 1.2;
}

.clinical-form__subtitle {
  font-size: 11px;
  color: var(--cd-gray-400);
  font-weight: 400;
}

.clinical-form__tabs {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  margin: 8px 16px;
  display: flex;
  flex-direction: column;

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 20px;
  }

  :deep(.el-tabs__header) {
    margin: 0;
    flex-shrink: 0;
    max-width: 100%;
    min-width: 0;
  }

  :deep(.el-tabs__nav-wrap) {
    padding: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: thin;
    scrollbar-color: var(--el-border-color) transparent;
    flex: 1 1 auto;
    min-width: 0;

    &.is-scrollable {
      padding: 0;
    }

    &::-webkit-scrollbar {
      height: 5px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--el-border-color);
      border-radius: 999px;
    }
  }

  :deep(.el-tabs__nav-scroll) {
    overflow: visible;
  }

  :deep(.el-tabs__nav-prev),
  :deep(.el-tabs__nav-next) {
    display: none;
  }

  :deep(.el-tabs__nav) {
    white-space: nowrap;
    flex-wrap: nowrap;
    transform: none !important;
  }

  :deep(.el-tabs__item) {
    font-size: 12px;
    padding: 0 14px;
    height: 38px;
    line-height: 38px;
    white-space: nowrap;
    flex-shrink: 0;
  }
}

.clinical-form--fullpage .clinical-form__tabs {
  margin: 0 0 12px;
}

.tab-label {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.tab-label__icon {
  opacity: 0.6;
}

.clinical-form__section {
  margin-bottom: 18px;
  padding: 14px 16px;
  border: 1px solid var(--cde-border);
  border-left: 3px solid var(--cd-primary);
  border-radius: 10px;
  background: var(--cd-white);
}

.clinical-form__section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--cde-border);
  font-size: 13px;
  font-weight: 700;
  color: var(--cd-primary-dark);
  letter-spacing: 0.01em;
}

.clinical-form__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--cde-border);
  background: var(--cd-white);
  flex-shrink: 0;
}

.clinical-form__footer-left {
  flex: 1 1 auto;
  min-width: 0;
}

.clinical-form__draft-status {
  font-size: 12px;
  color: var(--el-color-primary);
  font-style: italic;
}

.clinical-form__footer-right {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
</style>
