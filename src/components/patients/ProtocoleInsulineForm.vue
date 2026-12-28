<template>
  <div class="protocole-form" :class="{ 'protocole-form--fullpage': hideHeader }">
    <div v-if="!hideHeader" class="protocole-form__header">
      <div class="protocole-form__header-left">
        <h3 class="protocole-form__title">Protocole insulinothérapie</h3>
        <el-tag :type="resigning ? 'success' : 'warning'" size="small" effect="light">
          {{ resigning ? 'Signé' : 'Brouillon' }}
        </el-tag>
      </div>
      <el-button text size="small" @click="$emit('close')">Fermer</el-button>
    </div>

    <div class="protocole-form__body">
      <DocumentSectionNav
        v-model="activeSection"
        :tabs="PROTOCOLE_SECTION_TABS"
        class="protocole-form__nav"
      />

      <section v-show="activeSection === 'parametres'" class="protocole-section" data-section="parametres">
        <h4>Choix du protocole</h4>
        <el-form label-position="top">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="Type d’insuline">
                <el-select
                  v-model="formData.typeInsuline"
                  class="protocole-type-select"
                  :disabled="readonly"
                  style="width: 100%"
                  @change="onTypeInsulineChange"
                >
                  <el-option
                    v-for="opt in PROTOCOLE_TYPE_OPTIONS"
                    :key="opt.value"
                    :label="opt.label"
                    :value="opt.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>

            <template v-if="isLente">
              <el-col :span="12">
                <el-form-item label="Type">
                  <el-select
                    v-model="formData.typeInsulineLente"
                    class="protocole-slow-type-select"
                    :disabled="readonly"
                    style="width: 100%"
                    placeholder="Sélectionner le type d’insuline lente"
                  >
                    <el-option
                      v-for="opt in INSULINE_LENTE_TYPE_OPTIONS"
                      :key="opt.value"
                      :label="opt.label"
                      :value="opt.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="Période">
                  <el-select
                    v-model="formData.periode"
                    class="protocole-periode-select"
                    :disabled="readonly"
                    placeholder="Choisir la période"
                    style="width: 100%"
                  >
                    <el-option label="Matin" value="matin" />
                    <el-option label="Soir" value="soir" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col v-if="formData.periode" :span="12">
                <el-form-item :label="'Dose du ' + periodeLabel + ' (UI)'">
                  <div class="protocole-dose-field">
                    <el-input-number
                      v-model="formData.doseLente"
                      class="protocole-dose-input"
                      :min="0"
                      :disabled="readonly"
                      controls-position="right"
                    />
                    <span class="protocole-unit">UI</span>
                  </div>
                </el-form-item>
              </el-col>
            </template>

            <template v-else>
              <el-col :span="12">
                <el-form-item label="Insulatard du matin (UI)">
                  <div class="protocole-dose-field">
                    <el-input-number
                      v-model="formData.insulatardMatin"
                      :min="0"
                      :disabled="readonly"
                      controls-position="right"
                    />
                    <span class="protocole-unit">UI</span>
                  </div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="Insulatard du soir (UI)">
                  <div class="protocole-dose-field">
                    <el-input-number
                      v-model="formData.insulatardSoir"
                      :min="0"
                      :disabled="readonly"
                      controls-position="right"
                    />
                    <span class="protocole-unit">UI</span>
                  </div>
                </el-form-item>
              </el-col>
            </template>
          </el-row>
        </el-form>
      </section>

      <section v-show="activeSection === 'grille'" class="protocole-section" data-section="grille">
        <h4>Grille d’ajustement</h4>
        <el-form label-position="top">
          <el-row :gutter="16">
            <el-col :span="8">
              <el-form-item label="Facteur de pondération">
                <el-input-number
                  v-model="formData.facteurPonderation"
                  :step="0.01"
                  :disabled="readonly"
                  controls-position="right"
                />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>

        <table class="protocole-grid">
          <thead>
            <tr>
              <th>Glycémie mesurée</th>
              <th v-for="repas in PROTOCOLE_REPAS" :key="repas">{{ repas }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(rangeLabel, row) in formData.rangeLabels" :key="row">
              <td class="protocole-grid__range">
                <div v-if="editingRange === row" class="protocole-range-edit">
                  <el-input
                    v-model="formData.rangeLabels[row]"
                    class="protocole-range-edit-input"
                    size="small"
                    :disabled="readonly"
                    @keyup.enter="finishEditRange"
                    @blur="finishEditRange"
                  />
                  <el-button size="small" text @click="finishEditRange">
                    <el-icon><Check /></el-icon>
                  </el-button>
                </div>
                <div v-else class="protocole-range-display">
                  <span class="protocole-range-label">{{ rangeLabel }}</span>
                  <el-button
                    v-if="!readonly"
                    class="protocole-range-btn"
                    size="small"
                    text
                    circle
                    aria-label="Modifier l’intervalle"
                    title="Modifier l’intervalle"
                    @click="startEditRange(row)"
                  >
                    <el-icon><Edit /></el-icon>
                  </el-button>
                </div>
              </td>
              <td v-for="(repas, col) in PROTOCOLE_REPAS" :key="col" class="protocole-grid__cell">
                <template v-if="row < PROTOCOLE_NUMERIC_ROWS">
                  <div class="protocole-cell-label">{{ cellLabel(rangeLabel, repas) }}</div>
                  <el-input-number
                    v-model="formData['dose_' + row + '_' + col]"
                    size="small"
                    :min="0"
                    :disabled="readonly"
                    controls-position="right"
                    style="width: 100%"
                    :aria-label="cellLabel(rangeLabel, repas)"
                  />
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>

    <div class="protocole-form__footer">
      <span v-if="draftStatus" class="protocole-form__draft">{{ draftStatus }}</span>
      <div class="protocole-form__footer-right">
        <el-button size="small" @click="handlePreview">Prévisualisation</el-button>
        <el-button size="small" :loading="pdfLoading" @click="handleExportPdf">Télécharger PDF</el-button>
        <el-button size="small" :loading="saving" :disabled="readonly || saving || signing" @click="handleSaveDraft">
          Enregistrer Brouillon
        </el-button>
        <el-button
          v-if="!readonly"
          type="primary"
          size="small"
          :loading="signing"
          :disabled="saving || signing"
          @click="handleSign"
        >
          {{ resigning ? 'Resigner' : 'Signer' }}
        </el-button>
      </div>
    </div>

    <HtmlPreviewDialog
      ref="previewDialogRef"
      title="Aperçu — Protocole insulinothérapie"
      channel="clinical-documents:preview"
      download-channel="clinical-documents:export-pdf"
      :params="previewParams"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, Edit } from '@element-plus/icons-vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
import DocumentSectionNav, { type DocumentSectionTab } from '@/components/patients/DocumentSectionNav.vue'
import { ipcInvoke } from '@/utils/ipc'
import {
  INSULINE_LENTE_TYPE_OPTIONS,
  PROTOCOLE_NUMERIC_ROWS,
  PROTOCOLE_REPAS,
  PROTOCOLE_TYPE_OPTIONS,
  buildProtocoleCellLabel,
  getDefaultRangesForType,
  isLenteProtocol,
  normalizeProtocoleInsulineData,
  type ProtocoleTypeValue,
} from '@/utils/protocole-insuline'
import {
  propagateProtocoleGrid,
  snapshotProtocoleGrid,
  type ProtocoleDoseColumns,
} from '@/utils/protocole-insuline-calc'

const props = defineProps<{
  modelValue: Record<string, any>
  readonly: boolean
  contactId: string | null
  contactDisplay: string | null
  documentId?: string | null
  documentCreatedAt?: string | null
  resigning?: boolean
  hideHeader?: boolean
}>()

const PROTOCOLE_SECTION_TABS: DocumentSectionTab[] = [
  { key: 'parametres', label: 'Paramètres' },
  { key: 'grille', label: 'Grille d’ajustement' },
]
const activeSection = ref('parametres')

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, any>]
  save: [formData: Record<string, any>]
  sign: []
  close: []
}>()

const DOSE_COLUMNS: ProtocoleDoseColumns = {
  0: Array.from({ length: PROTOCOLE_NUMERIC_ROWS }, (_, row) => 'dose_' + row + '_0'),
  1: Array.from({ length: PROTOCOLE_NUMERIC_ROWS }, (_, row) => 'dose_' + row + '_1'),
  2: Array.from({ length: PROTOCOLE_NUMERIC_ROWS }, (_, row) => 'dose_' + row + '_2'),
}

const formData = ref<Record<string, any>>(normalizeProtocoleInsulineData(props.modelValue))
let gridSnapshot = snapshotProtocoleGrid(formData.value, DOSE_COLUMNS)
let lastEmitted = ''

const isLente = computed(() => isLenteProtocol(formData.value.typeInsuline))
const periodeLabel = computed(() => formData.value.periode === 'soir' ? 'Soir' : 'Matin')

const editingRange = ref<number | null>(null)
const saving = ref(false)
const signing = ref(false)
const pdfLoading = ref(false)
const draftStatus = ref('')
const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const previewParams = computed(() => props.documentId ? { docId: props.documentId } : {})

function cellLabel(rangeLabel: string, repas: string): string {
  return buildProtocoleCellLabel(String(rangeLabel ?? ''), repas)
}

function emitSnapshot() {
  const snap = JSON.parse(JSON.stringify(formData.value)) as Record<string, any>
  const json = JSON.stringify(snap)
  if (json === lastEmitted) return
  lastEmitted = json
  emit('update:modelValue', snap)
}

function onTypeInsulineChange(value: ProtocoleTypeValue) {
  formData.value.rangeLabels = getDefaultRangesForType(value)
  editingRange.value = null
  if (isLenteProtocol(value)) {
    formData.value.insulatardMatin = null
    formData.value.insulatardSoir = null
  } else {
    formData.value.typeInsulineLente = ''
    formData.value.periode = ''
    formData.value.doseLente = null
  }
}

function startEditRange(index: number) {
  if (props.readonly) return
  editingRange.value = index
}

function finishEditRange() {
  editingRange.value = null
}

watch(() => props.modelValue, (val) => {
  if (!val) return
  const json = JSON.stringify(val)
  if (lastEmitted && json === lastEmitted) return
  formData.value = normalizeProtocoleInsulineData(val)
  gridSnapshot = snapshotProtocoleGrid(formData.value, DOSE_COLUMNS)
  lastEmitted = ''
}, { deep: true, immediate: true })

watch(formData, () => {
  propagateProtocoleGrid(formData.value, DOSE_COLUMNS, gridSnapshot)
  gridSnapshot = snapshotProtocoleGrid(formData.value, DOSE_COLUMNS)
  emitSnapshot()
}, { deep: true })

function handlePreview() {
  if (!props.documentId) {
    ElMessage.warning('Enregistrez d’abord le document pour prévisualiser le PDF')
    return
  }
  previewDialogRef.value?.open()
}

async function handleExportPdf() {
  if (!props.documentId) {
    ElMessage.warning('Enregistrez d’abord le document pour générer le PDF')
    return
  }
  pdfLoading.value = true
  try {
    const saved = await ipcInvoke<string>('clinical-documents:export-pdf', { docId: props.documentId })
    ElMessage.success('Fichier enregistré : ' + saved)
  } catch {
    // ipcInvoke affiche déjà l’erreur
  } finally {
    pdfLoading.value = false
  }
}

async function handleSaveDraft() {
  if (saving.value) return
  saving.value = true
  try {
    const snap = JSON.parse(JSON.stringify(formData.value)) as Record<string, any>
    lastEmitted = JSON.stringify(snap)
    emit('update:modelValue', snap)
    emit('save', snap)
    draftStatus.value = ''
    await nextTick()
  } finally {
    saving.value = false
  }
}

async function handleSign() {
  try {
    await ElMessageBox.confirm(
      props.resigning
        ? 'Resigner ce document ? L’ancienne signature sera écrasée.'
        : 'Êtes-vous sûr de vouloir signer et verrouiller ce document ? Cette action est irréversible.',
      props.resigning ? 'Re-signature' : 'Confirmation de signature',
      { confirmButtonText: props.resigning ? 'Resigner' : 'Signer', cancelButtonText: 'Annuler', type: 'warning' },
    )
  } catch {
    return
  }
  signing.value = true
  try {
    const snap = JSON.parse(JSON.stringify(formData.value)) as Record<string, any>
    lastEmitted = JSON.stringify(snap)
    emit('update:modelValue', snap)
    emit('save', snap)
    await nextTick()
    emit('sign')
  } finally {
    signing.value = false
  }
}
</script>

<style scoped>
.protocole-form { display: flex; flex-direction: column; gap: 10px; height: 100%; min-height: 0; }
.protocole-form__header { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid #e2e8f0; }
.protocole-form__header-left { display: flex; align-items: center; gap: 10px; }
.protocole-form__title { margin: 0; font-size: 16px; font-weight: 600; }
.protocole-form__body { flex: 1; overflow: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 14px; }
.protocole-form__nav { margin-bottom: 12px; }
.protocole-section { border: 1px solid #dbe4ee; border-radius: 8px; padding: 12px 14px; background: #fff; }
.protocole-section h4 { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: #0e6b6a; }
.protocole-dose-field { display: flex; align-items: center; gap: 8px; }
.protocole-unit { font-size: 12px; color: #475467; font-weight: 600; }
.protocole-grid { width: 100%; border-collapse: collapse; margin-top: 4px; }
.protocole-grid th, .protocole-grid td { border: 1px solid #e2e8f0; padding: 6px 8px; font-size: 12px; vertical-align: middle; }
.protocole-grid th { background: #f8fafc; color: #334155; text-align: left; }
.protocole-grid__range { min-width: 170px; background: #f8fafc; }
.protocole-range-display, .protocole-range-edit { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.protocole-range-label { font-weight: 600; }
.protocole-range-edit-input { flex: 1; min-width: 80px; }
.protocole-cell-label { font-size: 11px; color: #64748b; margin-bottom: 3px; }
.protocole-form__footer { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-top: 1px solid #e2e8f0; background: #fff; }
.protocole-form__footer-right { display: flex; gap: 8px; flex-wrap: wrap; }
.protocole-form__draft { font-size: 12px; color: #64748b; }
</style>
