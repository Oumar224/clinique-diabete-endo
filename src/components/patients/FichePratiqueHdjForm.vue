<template>
  <div class="hdj-form" :class="{ 'hdj-form--fullpage': hideHeader }">
    <div v-if="!hideHeader" class="hdj-form__header">
      <div class="hdj-form__header-left">
        <h3 class="hdj-form__title">Hôpital Du Jour</h3>
        <el-tag :type="resigning ? 'success' : 'warning'" size="small" effect="light">
          {{ resigning ? 'Signé' : 'Brouillon' }}
        </el-tag>
      </div>
      <el-button text size="small" @click="$emit('close')">Fermer</el-button>
    </div>

    <DossierPatientHeader :contact-display="contactDisplay" :admission="{}" :prominent="hideHeader" />

    <el-form label-position="top" size="small" class="hdj-form__body" @submit.prevent>
      <el-tabs v-model="activeSection" type="border-card" class="hdj-form__tabs">

        <el-tab-pane name="informationsGenerales">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <rect x="1.5" y="1.5" width="11" height="11" rx="1.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M4.5 4.5H9.5" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M4.5 7H9.5" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M4.5 9.5H7.5" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Informations générales</span>
            </span>
          </template>
          <section class="hdj-section" data-section="informationsGenerales">
        <h4>Informations générales</h4>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="Date">
              <el-date-picker v-model="formData.date" type="date" value-format="YYYY-MM-DD" :disabled="readonly" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="Motif">
              <el-select v-model="formData.motif" :disabled="readonly" style="width:100%">
                <el-option label="Diabète" value="diabete" />
                <el-option label="HTA" value="hta" />
                <el-option label="Autres" value="autres" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="isAutresMotif" :span="8">
            <el-form-item label="Autre motif (champ libre)">
              <el-input v-model="formData.motifAutre" :disabled="readonly" placeholder="Préciser le motif…" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="Poids (kg)">
              <el-input-number v-model="formData.poids" :min="0" :disabled="readonly" controls-position="right" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="Taille (cm)">
              <el-input-number v-model="formData.taille" :min="0" :disabled="readonly" controls-position="right" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="IMC (kg/m²)">
              <el-input :model-value="fmt(derived.imc)" disabled />
            </el-form-item>
          </el-col>
        </el-row>
          </section>
        </el-tab-pane>

        <el-tab-pane name="avantSectionA">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="4" r="2.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M2 12C2 9.79086 4.23858 8 7 8C9.76142 8 12 9.79086 12 12" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Avant la Section A</span>
            </span>
          </template>
          <section class="hdj-section" data-section="avantSectionA">
        <h4>Avant la Section A</h4>
        <div class="hdj-rich-field">
          <label>Plaintes du jour</label>
          <RichTextEditor v-model="formData.plaintesDuJour" :readonly="readonly" :rows="2" placeholder="Plaintes du jour…" />
        </div>
        <div class="hdj-rich-field">
          <label>Traitement actuel</label>
          <RichTextEditor v-model="formData.traitementActuel" :readonly="readonly" :rows="2" placeholder="Traitement actuel…" />
        </div>
        <div class="hdj-rich-field">
          <label>Examen physique</label>
          <RichTextEditor v-model="formData.examenPhysique" :readonly="readonly" :rows="2" placeholder="Examen physique…" />
        </div>
          </section>
        </el-tab-pane>

        <el-tab-pane name="holterGlycemique">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M7 4V7L9 9" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Section A — Holter glycémique</span>
            </span>
          </template>
          <section class="hdj-section" data-section="holterGlycemique">
        <h4>Section A — Holter glycémique</h4>
        <el-row :gutter="16">
          <el-col v-for="g in GLYCEMIE_FIELDS" :key="g.key" :span="6">
            <el-form-item :label="g.label">
              <el-input-number v-model="formData[g.key]" :min="0" :step="0.1" :disabled="readonly" controls-position="right" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
          </section>
        </el-tab-pane>

        <el-tab-pane name="holterTensionnel">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M7 4V7L9 9" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Section B — Holter tensionnel</span>
            </span>
          </template>
          <section class="hdj-section" data-section="holterTensionnel">
        <h4>Section B — Holter tensionnel</h4>
        <table class="hdj-table">
          <thead>
            <tr><th>Mesure</th><th>TA systolique (mmHg)</th><th>TA diastolique (mmHg)</th><th>FC (bpm)</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in formData.taMesures" :key="row.id">
              <td>{{ idx + 1 }}</td>
              <td><el-input-number v-model="row.systolique" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="row.diastolique" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="row.fc" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td>
                <el-button v-if="!readonly && formData.taMesures.length > 1" text type="danger" size="small" @click="removeTaMesure(idx)">Supprimer</el-button>
              </td>
            </tr>
            <tr class="hdj-table__avg">
              <td>Moyenne du jour</td>
              <td>{{ fmt(derived.taMoyenneJour.systolique) }}</td>
              <td>{{ fmt(derived.taMoyenneJour.diastolique) }}</td>
              <td>{{ fmt(derived.taMoyenneJour.fc) }}</td>
              <td></td>
            </tr>
            <tr class="hdj-table__avg">
              <td>Moyenne historique</td>
              <td>{{ fmt(derived.taMoyenneHistorique.systolique) }}</td>
              <td>{{ fmt(derived.taMoyenneHistorique.diastolique) }}</td>
              <td>{{ fmt(derived.taMoyenneHistorique.fc) }}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <el-button v-if="!readonly" size="small" @click="addTaMesure">Ajouter une mesure</el-button>
          </section>
        </el-tab-pane>

        <el-tab-pane name="ips">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M7 4V7L9 9" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Section C — Indice de pression systolique (IPS)</span>
            </span>
          </template>
          <section class="hdj-section" data-section="ips">
        <h4>Section C — Indice de pression systolique (IPS)</h4>
        <table class="hdj-table">
          <thead><tr><th>Paramètre</th><th>Droit</th><th>Gauche</th></tr></thead>
          <tbody>
            <tr>
              <td>TA systolique — bras (mmHg)</td>
              <td><el-input-number v-model="formData.taBrasDroit" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="formData.taBrasGauche" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
            </tr>
            <tr>
              <td>TA systolique — cheville (mmHg)</td>
              <td><el-input-number v-model="formData.taChevilleDroite" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="formData.taChevilleGauche" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
            </tr>
            <tr class="hdj-table__avg">
              <td>IPS (TA bras / TA cheville)</td>
              <td>{{ fmt(derived.ipsDroit) }}</td>
              <td>{{ fmt(derived.ipsGauche) }}</td>
            </tr>
            <tr class="hdj-table__avg">
              <td>AOMI suspect (IPS &lt; 0,8)</td>
              <td colspan="2">{{ derived.aomiSuspect || '—' }}</td>
            </tr>
          </tbody>
        </table>
          </section>
        </el-tab-pane>

        <el-tab-pane name="ecg">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 7L4 4L7 7L10 4L13 7" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M1 10L4 7L7 10L10 7L13 10" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 2"/>
              </svg>
              <span>Section D — Électrocardiogramme (ECG)</span>
            </span>
          </template>
          <section class="hdj-section" data-section="ecg">
        <h4>Section D — Électrocardiogramme (ECG)</h4>
        <el-row :gutter="16">
          <el-col :span="6">
            <el-form-item label="Rythme sinusal">
              <el-select v-model="formData.rythmeSinusal" :disabled="readonly" style="width:100%">
                <el-option label="Oui" value="Oui" /><el-option label="Non" value="Non" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="Fc (bpm)">
              <el-input-number v-model="formData.fcEcg" :min="0" :disabled="readonly" controls-position="right" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="Troubles de conduction">
              <el-select v-model="formData.troublesConduction" :disabled="readonly" style="width:100%">
                <el-option label="Oui" value="Oui" /><el-option label="Non" value="Non" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="Troubles de repolarisation">
              <el-select v-model="formData.troublesRepolarisation" :disabled="readonly" style="width:100%">
                <el-option label="Oui" value="Oui" /><el-option label="Non" value="Non" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hdj-rich-field">
          <label>Commentaire — Envoyer ECG</label>
          <RichTextEditor v-model="formData.commentaireEnvoyerEcg" :readonly="readonly" :rows="2" placeholder="Commentaire / envoi ECG…" />
        </div>
          </section>
        </el-tab-pane>

        <el-tab-pane name="ho">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="0.8"/>
                <path d="M7 4V7L9 9" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Section E — Test d’hypotension orthostatique (HO)</span>
            </span>
          </template>
          <section class="hdj-section" data-section="ho">
        <h4>Section E — Test d’hypotension orthostatique (HO)</h4>
        <table class="hdj-table">
          <thead><tr><th>Position du patient</th><th>TA systolique</th><th>TA diastolique</th><th>FC (bpm)</th></tr></thead>
          <tbody>
            <tr v-for="pos in HO_POSITIONS" :key="pos.slug">
              <td>{{ pos.label }}</td>
              <td><el-input-number v-model="formData[pos.sysKey]" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="formData[pos.diaKey]" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
              <td><el-input-number v-model="formData[pos.fcKey]" :min="0" :disabled="readonly" controls-position="right" style="width:100%" /></td>
            </tr>
            <tr class="hdj-table__avg">
              <td>Présence d’HO (auto : variation &gt; 20)</td>
              <td colspan="3">{{ derived.presenceHo || '—' }}</td>
            </tr>
            <tr class="hdj-table__avg">
              <td>Observation (unique)</td>
              <td colspan="3">{{ derived.observationHo || '—' }}</td>
            </tr>
          </tbody>
        </table>
          </section>
        </el-tab-pane>

        <el-tab-pane name="bilanSanguin">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M2 3H12" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M2 7H12" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M2 11H12" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <rect x="0.5" y="0.5" width="13" height="13" rx="1.5" stroke="currentColor" stroke-width="0.8"/>
              </svg>
              <span>Section F — Bilan sanguin / urinaire</span>
            </span>
          </template>
          <section class="hdj-section" data-section="bilanSanguin">
        <h4>Section F — Bilan sanguin / urinaire</h4>
        <p class="hdj-static">{{ formData.bilanStatique }}</p>
        <div class="hdj-blood">
          <div class="hdj-blood__head">
            <strong>Dernier examen de type sang</strong>
            <el-button size="small" :disabled="!patientId" @click="fetchDernierExamenSang">Récupérer</el-button>
          </div>
          <template v-if="formData.dernierExamenSang?.results?.length">
            <div class="hdj-blood__meta">
              {{ formData.dernierExamenSang.date || 'Date non renseignée' }}
              <span v-if="formData.dernierExamenSang.examName"> — {{ formData.dernierExamenSang.examName }}</span>
            </div>
            <ul class="hdj-blood__list">
              <li v-for="(r, idx) in formData.dernierExamenSang.results" :key="idx">
                {{ r.parameterName }} : <strong>{{ r.value }}</strong> {{ r.unit || '' }}
              </li>
            </ul>
          </template>
          <div v-else class="hdj-blood__empty">Aucun examen de type sang récupéré.</div>
        </div>
        <div class="hdj-rich-field">
          <label>Commentaire — Bilan sanguin</label>
          <RichTextEditor v-model="formData.commentaireBilanSanguin" :readonly="readonly" :rows="2" placeholder="Commentaire formaté du bilan sanguin…" />
        </div>
          </section>
        </el-tab-pane>

        <el-tab-pane name="courbes">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 7L4 4L7 7L10 4L13 7" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M1 10L4 7L7 10L10 7L13 10" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 2"/>
              </svg>
              <span>Courbes et graphiques</span>
            </span>
          </template>
          <section class="hdj-section" data-section="courbes">
        <h4>Courbes et graphiques</h4>
        <div v-if="chartList.length" class="hdj-charts">
          <HdjLineChart v-for="(chart, idx) in chartList" :key="idx" :chart="chart" />
        </div>
        <p v-else class="hdj-static">Aucune donnée numérique à tracer pour le moment.</p>
          </section>
        </el-tab-pane>

        <el-tab-pane name="commentaires">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <rect x="2" y="1" width="10" height="12" rx="1.5" stroke="currentColor" stroke-width="0.8" fill="currentColor" fill-opacity="0.06"/>
                <path d="M5 4.5H9" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M5 6.5H8" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M5 8.5H7" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Commentaires</span>
            </span>
          </template>
          <section class="hdj-section" data-section="commentaires">
        <h4>Commentaires</h4>
        <RichTextEditor v-model="formData.commentaires" :readonly="readonly" :rows="3" placeholder="Commentaires…" />
          </section>
        </el-tab-pane>

        <el-tab-pane name="prochainsRdv">
          <template #label>
            <span class="tab-label">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M10 2L13 5L10 8" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M1 5H10" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
                <path d="M13 9V12C13 12.5523 12.5523 13 12 13H2C1.44772 13 1 12.5523 1 12V3" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
              <span>Prochains rendez-vous</span>
            </span>
          </template>
          <section class="hdj-section" data-section="prochainsRdv">
        <h4>Prochains rendez-vous</h4>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="Rendez-vous HDJ">
              <el-date-picker v-model="formData.prochainRdv1" type="date" value-format="YYYY-MM-DD" :disabled="readonly" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Rendez-vous de suivi">
              <el-date-picker v-model="formData.prochainRdv2" type="date" value-format="YYYY-MM-DD" :disabled="readonly" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
          </section>
        </el-tab-pane>
      </el-tabs>
    </el-form>

    <div class="hdj-form__footer">
      <div class="hdj-form__footer-left">
        <span v-if="draftStatus" class="hdj-form__draft">{{ draftStatus }}</span>
      </div>
      <div class="hdj-form__footer-right">
        <el-button size="default" @click="handlePreview">Prévisualisation</el-button>
        <el-button :loading="pdfLoading" size="default" @click="handleExportPdf">Télécharger PDF</el-button>
        <el-button :loading="saving" :disabled="readonly" size="default" @click="handleSaveDraft">Enregistrer Brouillon</el-button>
        <el-button v-if="!readonly" type="primary" :loading="signing" :disabled="saving || signing" size="default" @click="handleSign">
          {{ resigning ? 'Resigner' : 'Signer' }}
        </el-button>
      </div>
    </div>

    <HtmlPreviewDialog
      ref="previewDialogRef"
      title="Aperçu — Hôpital Du Jour"
      channel="export:hdj-preview"
      download-channel="export:hdj-pdf"
      :params="previewParams"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import RichTextEditor from './RichTextEditor.vue'
import DossierPatientHeader from './DossierPatientHeader.vue'
import HdjLineChart from './hdj/HdjLineChart.vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
import { ipcInvoke } from '@/utils/ipc'
import { usePatientContext } from '@/composables/usePatientContext'
import { useExport } from '@/composables/useExport'
import {
  HO_POSITIONS,
  computeHdjDerived,
  defaultHdjFormData,
  makeHdjTaMesure,
  mapBloodExamResults,
  normalizeHdjFormData,
  pickLatestBloodRequest,
  type HdjChartData,
  type HdjHistoryEntry,
} from '@/utils/hdj'

const activeSection = ref('informationsGenerales')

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

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, any>]
  save: [formData: Record<string, any>]
  sign: []
  close: []
}>()

const { activePatient } = usePatientContext()
const { exportHdjPdf } = useExport()
const patientId = computed<number | null>(() => activePatient.value?.id ?? null)

const formData = ref<Record<string, any>>(normalizeHdjFormData(props.modelValue ?? defaultHdjFormData()))
const historyDocs = ref<HdjHistoryEntry[]>([])
const saving = ref(false)
const signing = ref(false)
const pdfLoading = ref(false)
const draftStatus = ref('')
const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)

const GLYCEMIE_FIELDS = [
  { key: 'glycemie1', label: 'Glycémie à jeun (8h)' },
  { key: 'glycemie2', label: 'Post-prandiale 10h' },
  { key: 'glycemie3', label: 'Pré-prandiale 12h' },
  { key: 'glycemie4', label: 'Post-prandiale 16h' },
]

const isAutresMotif = computed(() => ['autres', 'Autres'].includes(String(formData.value.motif ?? '')))
const derived = computed(() => computeHdjDerived(formData.value, historyDocs.value))
const chartList = computed<HdjChartData[]>(() => {
  const g = derived.value.graphiques
  return [g.ta, g.fc, g.glycemie, g.bio].filter((c): c is HdjChartData => Boolean(c))
})

function fmt(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function addTaMesure() {
  if (!Array.isArray(formData.value.taMesures)) formData.value.taMesures = []
  formData.value.taMesures.push(makeHdjTaMesure())
}

function removeTaMesure(index: number) {
  if (!Array.isArray(formData.value.taMesures)) return
  if (formData.value.taMesures.length <= 1) return
  formData.value.taMesures.splice(index, 1)
}

function assignIfChanged(key: string, value: unknown) {
  const next = value == null ? null : JSON.parse(JSON.stringify(value))
  if (JSON.stringify(formData.value[key]) === JSON.stringify(next)) return
  formData.value[key] = next
}

function syncDerivedIntoFormData() {
  const d = derived.value
  assignIfChanged('imc', d.imc)
  assignIfChanged('taMoyenneJour', d.taMoyenneJour)
  assignIfChanged('taMoyenneHistorique', d.taMoyenneHistorique)
  assignIfChanged('ipsDroit', d.ipsDroit)
  assignIfChanged('ipsGauche', d.ipsGauche)
  assignIfChanged('aomiSuspect', d.aomiSuspect)
  assignIfChanged('presenceHo', d.presenceHo)
  assignIfChanged('observationHo', d.observationHo)
  assignIfChanged('graphiques', d.graphiques)
}

let lastEmitted = ''

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function emitSnapshot() {
  syncDerivedIntoFormData()
  const snap = clone(formData.value)
  const json = JSON.stringify(snap)
  if (json === lastEmitted) return
  lastEmitted = json
  emit('update:modelValue', snap)
}

function buildExportFormData(): Record<string, any> {
  const snap = clone(formData.value)
  const d = computeHdjDerived(snap, historyDocs.value)
  return {
    ...snap,
    imc: d.imc,
    taMoyenneJour: d.taMoyenneJour,
    taMoyenneHistorique: d.taMoyenneHistorique,
    ipsDroit: d.ipsDroit,
    ipsGauche: d.ipsGauche,
    aomiSuspect: d.aomiSuspect,
    presenceHo: d.presenceHo,
    observationHo: d.observationHo,
    graphiques: d.graphiques,
  }
}

watch(() => props.modelValue, (val) => {
  if (!val) return
  const json = JSON.stringify(val)
  if (lastEmitted && json === lastEmitted) return
  formData.value = normalizeHdjFormData(val)
  lastEmitted = ''
}, { immediate: true, deep: true })

watch(formData, () => {
  emitSnapshot()
}, { deep: true })

function parseDocFormData(raw: unknown): Record<string, any> {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) } catch { return {} }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, any> : {}
}

async function fetchHistory() {
  if (!patientId.value) return
  try {
    const rawDocs = await ipcInvoke<any[]>('clinical-documents:list-by-patient', { patientId: patientId.value })
    const entries: HdjHistoryEntry[] = []
    for (const raw of rawDocs ?? []) {
      const code = raw?.documentTypeCode ?? raw?.documentType?.code
      if (code !== 'fiche-pratique-hdj') continue
      if (props.documentId && String(raw?.id) === String(props.documentId)) continue
      const fd = parseDocFormData(raw?.formData ?? raw?.form_data)
      const date = String(fd.date || raw?.createdAt || raw?.created_at || '').slice(0, 10)
      if (!date && Object.keys(fd).length === 0) continue
      entries.push({ date, formData: fd })
    }
    historyDocs.value = entries
    emitSnapshot()
  } catch {
    historyDocs.value = []
  }
}

async function fetchDernierExamenSang() {
  if (!patientId.value) return
  try {
    const requests = await ipcInvoke<any[]>('exam-request:list', { patientId: patientId.value })
    const req = pickLatestBloodRequest(requests ?? [])
    if (!req || req.id == null) return
    const results = await ipcInvoke<any[]>('exam-results:list-by-request', { examRequestId: req.id })
    formData.value.dernierExamenSang = mapBloodExamResults(req, results ?? [])
    emitSnapshot()
  } catch {
    // silencieux : le champ reste vide / saisie manuelle possible
  }
}

onMounted(() => {
  void fetchHistory()
  void fetchDernierExamenSang()
})

watch(patientId, (id, old) => {
  if (!id || id === old) return
  void fetchHistory()
  void fetchDernierExamenSang()
})

const previewParams = computed(() => ({
  documentId: props.documentId ?? null,
  patientId: patientId.value,
  contactId: props.contactId,
  formData: buildExportFormData(),
}))

function handlePreview() {
  if (!patientId.value) {
    ElMessage.warning('Aucun patient actif. Enregistrez d\'abord le document pour prévisualiser le PDF')
    return
  }
  previewDialogRef.value?.open()
}

async function handleExportPdf() {
  if (!patientId.value) {
    ElMessage.warning('Aucun patient actif. Enregistrez d\'abord le document pour générer le PDF')
    return
  }
  pdfLoading.value = true
  try {
    await exportHdjPdf({
      documentId: props.documentId ?? null,
      patientId: patientId.value,
      contactId: props.contactId,
      formData: buildExportFormData(),
    })
  } finally {
    pdfLoading.value = false
  }
}

async function handleSaveDraft() {
  if (saving.value) return
  saving.value = true
  try {
    const snap = buildExportFormData()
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
        ? 'Resigner ce document ? L\'ancienne signature sera écrasée.'
        : 'Êtes-vous sûr de vouloir signer et verrouiller ce document ? Cette action est irréversible.',
      props.resigning ? 'Re-signature' : 'Confirmation de signature',
      { confirmButtonText: props.resigning ? 'Resigner' : 'Signer', cancelButtonText: 'Annuler', type: 'warning' },
    )
  } catch {
    return
  }
  signing.value = true
  try {
    const snap = buildExportFormData()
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
.hdj-form { display: flex; flex-direction: column; gap: 10px; height: 100%; min-height: 0; }
.hdj-form__header { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid #e2e8f0; }
.hdj-form__header-left { display: flex; align-items: center; gap: 10px; }
.hdj-form__title { margin: 0; font-size: 16px; font-weight: 600; }
.hdj-form__body { flex: 1; min-height: 0; overflow: hidden; padding: 0; display: flex; flex-direction: column; }
.hdj-form__tabs {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  margin: 8px 16px;
  display: flex;
  flex-direction: column;
}
.hdj-form__tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 20px;
}
.hdj-form__tabs :deep(.el-tabs__header) {
  margin: 0;
  flex-shrink: 0;
  max-width: 100%;
  min-width: 0;
}
.hdj-form__tabs :deep(.el-tabs__nav-wrap) {
  padding: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: var(--el-border-color) transparent;
  flex: 1 1 auto;
  min-width: 0;
}
.hdj-form__tabs :deep(.el-tabs__nav-wrap.is-scrollable) { padding: 0; }
.hdj-form__tabs :deep(.el-tabs__nav-wrap::-webkit-scrollbar) { height: 5px; }
.hdj-form__tabs :deep(.el-tabs__nav-scroll) { overflow: visible; }
.hdj-form__tabs :deep(.el-tabs__nav-prev),
.hdj-form__tabs :deep(.el-tabs__nav-next) { display: none; }
.hdj-form__tabs :deep(.el-tabs__nav) { white-space: nowrap; flex-wrap: nowrap; transform: none !important; }
.hdj-form__tabs :deep(.el-tabs__item) {
  font-size: 12px;
  padding: 0 14px;
  height: 38px;
  line-height: 38px;
  white-space: nowrap;
  flex-shrink: 0;
}
.tab-label {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.tab-label svg { flex-shrink: 0; opacity: 0.6; }
@media (max-width: 1366px) {
  .hdj-form__tabs { margin: 8px 10px; }
  .hdj-form__tabs :deep(.el-tabs__item) { padding: 0 9px; font-size: 11px; height: 36px; line-height: 36px; }
  .hdj-form__tabs :deep(.el-tabs__content) { padding: 16px; }
}
@media (max-width: 1200px) {
  .tab-label svg { display: none; }
  .hdj-form__tabs { margin: 6px 8px; }
  .hdj-form__tabs :deep(.el-tabs__content) { padding: 12px; }
}
.hdj-section { border: 1px solid #dbe4ee; border-radius: 8px; padding: 12px 14px; background: #fff; }
.hdj-section h4 { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: #0e6b6a; }
.hdj-rich-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
.hdj-rich-field label { font-size: 12px; font-weight: 600; color: #475467; }
.hdj-static { margin: 0 0 8px; font-size: 12px; color: #475467; }
.hdj-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
.hdj-table th, .hdj-table td { border: 1px solid #e2e8f0; padding: 6px 8px; font-size: 12px; vertical-align: middle; }
.hdj-table th { background: #f8fafc; text-align: left; color: #334155; }
.hdj-table__avg td { background: #f0fdfa; font-weight: 600; }
.hdj-blood { border: 1px dashed #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px; background: #f8fafc; }
.hdj-blood__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; font-size: 13px; }
.hdj-blood__meta { font-size: 12px; color: #475569; margin-bottom: 4px; }
.hdj-blood__list { margin: 0; padding-left: 18px; font-size: 12px; color: #334155; }
.hdj-blood__empty { font-size: 12px; color: #64748b; }
.hdj-charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 10px; }
.hdj-form__footer { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-top: 1px solid #e2e8f0; background: #fff; }
.hdj-form__footer-right { display: flex; gap: 8px; flex-wrap: wrap; }
.hdj-form__draft { font-size: 12px; color: #64748b; }
</style>

