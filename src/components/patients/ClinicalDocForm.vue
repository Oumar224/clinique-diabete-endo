<template>
  <div class="doc-form" :class="{ 'doc-form--fill': hideHeader }">
    <!-- No document selected -->
    <el-empty
      v-if="!document"
      description="Sélectionnez un document"
      :image-size="100"
    />

    <!-- Imported document: viewer + metadata -->
    <template v-else-if="document.source === 'imported'">
      <div class="doc-form__header">
        <div class="doc-form__header-left">
          <h3 class="doc-form__title">{{ document.title || 'Document importé' }}</h3>
          <el-tag type="info" size="small" effect="light">
            Importé
          </el-tag>
        </div>
      </div>

      <div class="doc-form__meta">
        <span v-if="document.createdBy" class="doc-form__meta-item">
          Créé par: <strong>{{ document.createdBy }}</strong>
        </span>
        <span class="doc-form__meta-item">
          Créé le: <strong>{{ formatDateTime(document.createdAt) }}</strong>
        </span>
        <span class="doc-form__meta-item">
          Importé le: <strong>{{ formatDateTime(document.updatedAt) }}</strong>
        </span>
      </div>

      <div class="doc-form__body doc-form__body--imported">
        <!-- PDF preview -->
        <iframe
          v-if="importedFileType === 'pdf' && document.pdfPath"
          :src="'file://' + document.pdfPath"
          class="doc-form__pdf-viewer"
        />
        <!-- Image preview -->
        <img
          v-else-if="importedFileType === 'image' && document.pdfPath"
          :src="'file://' + document.pdfPath"
          :alt="document.title"
          class="doc-form__image-viewer"
        />
        <!-- Doc / other: no inline preview -->
        <el-empty v-else description="Document importé" :image-size="80">
          <template #default>
            <p class="doc-form__imported-filename">
              {{ document.title || document.pdfPath?.split('/').pop() || 'Fichier inconnu' }}
            </p>
          </template>
        </el-empty>
      </div>

      <div class="doc-form__footer">
        <el-button
          v-if="document.pdfPath"
          type="primary"
          @click="openPdf(document.pdfPath!)"
        >
          Ouvrir dans le visionneuse système
        </el-button>
      </div>
    </template>

    <!-- Document with known type -->
    <template v-else-if="documentType">
      <!-- Schema v2: unique dynamic engine, selected by schema (not by code) -->
      <DynamicClinicalForm
        v-if="useDynamic"
        v-model="localFormData"
        :readonly="readonly"
        :resigning="document.status === 'signed'"
        :contact-id="document.contactId"
        :contact-display="contactDisplay"
        :document-id="document.id"
        :document-created-at="document.createdAt"
        :hide-header="hideHeader"
        :document-type="documentType"
        @save="handleSave"
        @sign="$emit('sign')"
        @close="$emit('close')"
      />

      <!-- Legacy fallback: dedicated forms kept until their schema is migrated -->
      <CrhDiabeteForm
        v-else-if="documentType.code === 'CRH_DIABETE'"
        v-model="localFormData"
        :readonly="readonly"
        :resigning="document.status === 'signed'"
        :contact-id="document.contactId"
        :contact-display="contactDisplay"
        :document-id="document.id"
        :document-created-at="document.createdAt"
        :hide-header="hideHeader"
        @save="handleSave"
        @sign="handleSign"
        @close="$emit('close')"
      />

      <!-- CRC Diabète: dedicated form -->
      <CrcDiabeteForm
        v-else-if="documentType.code === 'CRC_DIABETE'"
        v-model="localFormData"
        :readonly="readonly"
        :resigning="document.status === 'signed'"
        :contact-id="document.contactId"
        :contact-display="contactDisplay"
        :document-id="document.id"
        :document-created-at="document.createdAt"
        :hide-header="hideHeader"
        @save="handleSave"
        @sign="handleSign"
        @close="$emit('close')"
      />

      <!-- CRC Obésité: dedicated form -->
      <CrcObesiteForm
        v-else-if="documentType.code === 'CRC_OBESITE'"
        v-model="localFormData"
        :readonly="readonly"
        :resigning="document.status === 'signed'"
        :contact-id="document.contactId"
        :contact-display="contactDisplay"
        :document-id="document.id"
        :document-created-at="document.createdAt"
        :hide-header="hideHeader"
        @save="handleSave"
        @sign="handleSign"
        @close="$emit('close')"
      />

      <!-- CRC Diabète gestationnel: dedicated form -->
      <CrcGestaForm
        v-else-if="documentType.code === 'CRC_GESTA'"
        v-model="localFormData"
        :readonly="readonly"
        :resigning="document.status === 'signed'"
        :contact-id="document.contactId"
        :contact-display="contactDisplay"
        :document-id="document.id"
        :document-created-at="document.createdAt"
        :hide-header="hideHeader"
        @save="handleSave"
        @sign="handleSign"
        @close="$emit('close')"
      />

      <!-- Ordonnance Libre: dedicated form while its schema is not migrated -->
      <OrdonnanceLibreForm
        v-else-if="documentType.code === 'ORDONNANCE_LIBRE' && !useDynamic"
        :document="document"
        :document-type="documentType"
        :readonly="readonly"
        :contact-display="contactDisplay"
        @save="handleSave"
        @sign="handleSign"
        @close="$emit('close')"
      />

      <!-- Other document types: dynamic form renderer (sections en onglets, comme CRC) -->
      <template v-else>
        <!-- Document header -->
        <div class="doc-form__header">
          <div class="doc-form__header-left">
            <h3 class="doc-form__title">{{ documentType.label }}</h3>
            <el-tag
              :type="document.status === 'signed' ? 'success' : 'warning'"
              size="small"
              effect="light"
            >
              {{ document.status === 'signed' ? 'Signé' : 'Brouillon' }}
            </el-tag>
          </div>

        </div>

        <!-- Meta info -->
        <div class="doc-form__meta">
          <span v-if="document.createdBy" class="doc-form__meta-item">
            Créé par: <strong>{{ document.createdBy }}</strong>
          </span>
          <span class="doc-form__meta-item">
            Créé le: <strong>{{ formatDateTime(document.createdAt) }}</strong>
          </span>
          <span v-if="document.signedAt" class="doc-form__meta-item">
            Signé le: <strong>{{ formatDateTime(document.signedAt) }}</strong>
          </span>
          <span v-if="document.signedBy" class="doc-form__meta-item">
            Par: <strong>{{ document.signedBy }}</strong>
          </span>
        </div>

        <!-- Dynamic Form : onglets de navigation (sections sans rapport entre elles)
             + sous-sections collapsibles + aperçu inline (comme CRH/CRC) -->
        <div v-if="!bioAutofillPending" class="doc-form__body">
          <el-empty
            v-if="formSections.length === 0"
            description="Aucun champ à saisir pour ce document"
            :image-size="80"
          />

          <el-tabs
            v-else-if="formTabs.length > 1"
            v-model="activeTab"
            type="border-card"
            class="doc-form__tabs"
          >
            <el-tab-pane
              v-for="tab in formTabs"
              :key="tab.key"
              :name="tab.key"
            >
              <template #label>
                <span class="tab-label">{{ tab.label }}</span>
              </template>
              <ClinicalDocSection
                v-for="section in tab.sections"
                :key="section.key"
                :ref="el => registerSection(section.key, el)"
                :label="section.label"
                :keys="section.keys"
                :fields="section.fields"
                :inert="section.inert"
                :model-value="localFormData"
                :readonly="readonly"
                :default-open="section.key === formSections[0]?.key"
              />
            </el-tab-pane>
          </el-tabs>

          <template v-else>
            <ClinicalDocSection
              v-for="section in formSections"
              :key="section.key"
              :ref="el => registerSection(section.key, el)"
              :label="section.label"
              :keys="section.keys"
              :fields="section.fields"
              :inert="section.inert"
              :model-value="localFormData"
              :readonly="readonly"
              :default-open="section.key === formSections[0]?.key"
            />
          </template>
        </div>

        <!-- Footer actions (même footer que les formulaires CRC) -->
        <div v-if="!bioAutofillPending" class="doc-form__footer">
          <el-button
            size="default"
            @click="handlePreview"
          >
            <template #icon>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1.5 7C1.5 7 3.5 3.5 7 3.5C10.5 3.5 12.5 7 12.5 7C12.5 7 10.5 10.5 7 10.5C3.5 10.5 1.5 7 1.5 7Z" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>
                <circle cx="7" cy="7" r="1.8" stroke="currentColor" stroke-width="1"/>
              </svg>
            </template>
            Prévisualisation
          </el-button>
          <el-button
            :loading="pdfLoading"
            size="default"
            @click="handleExportPdf"
          >
            <template #icon>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M2 9.5V11.5C2 12.0523 2.44772 12.5 3 12.5H11C11.5523 11.5523 11.2761 11 11 11H2V9.5Z" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>
                <path d="M7 2V9M7 9L4.5 6.5M7 9L9.5 6.5" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </template>
            Télécharger PDF
          </el-button>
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
            {{ document.status === 'signed' ? 'Resigner' : 'Signer' }}
          </el-button>
        </div>

        <!-- Aperçu HTML inline (même canal que la liste du dossier) -->
        <HtmlPreviewDialog
          ref="previewDialogRef"
          :title="`Aperçu — ${documentType.label}`"
          channel="clinical-documents:preview"
          download-channel="clinical-documents:export-pdf"
          :params="previewParams"
        />
      </template>
    </template>

    <!-- Document type not found -->
    <el-empty
      v-else
      description="Type de document introuvable"
      :image-size="80"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { ClinicalDocumentDTO, ClinicalDocumentTypeDTO, FormFieldSchema } from '@/composables/useClinicalDocuments'
import { useClinicalDocuments } from '@/composables/useClinicalDocuments'
import { usePatientContext } from '@/composables/usePatientContext'
import { ipcInvoke } from '@/utils/ipc'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
import ClinicalDocSection from './ClinicalDocSection.vue'
import { SECTION_GROUPS } from '@/utils/document-sections'
import CrhDiabeteForm from './CrhDiabeteForm.vue'
import CrcDiabeteForm from './CrcDiabeteForm.vue'
import CrcObesiteForm from './CrcObesiteForm.vue'
import CrcGestaForm from './CrcGestaForm.vue'
import OrdonnanceLibreForm from './OrdonnanceLibreForm.vue'
import DynamicClinicalForm from './DynamicClinicalForm.vue'
import { isV2Schema } from '@/utils/clinicalFormSchema'
import { isHbA1c, latestBioValue } from '@/utils/bio-results'

const props = defineProps<{
  document: ClinicalDocumentDTO | null
  documentType: ClinicalDocumentTypeDTO | null
  readonly: boolean
  contactDisplay?: string
  hideHeader?: boolean
}>()

const emit = defineEmits<{
  save: [formData: Record<string, any>]
  sign: []
  close: []
}>()

const localFormData = ref<Record<string, any>>({})
const saving = ref(false)
const signing = ref(false)

/** Schema v2 documents are rendered by the single dynamic engine. */
const useDynamic = computed(() => isV2Schema(props.documentType?.formSchema))

const { openPdf } = useClinicalDocuments()
const { activePatient, age } = usePatientContext()

const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const pdfLoading = ref(false)

/**
 * Champs auto-récupérables : identité patient, médecin traitant, date du
 * contact, doublon d'âge et IMC (calculé depuis poids/taille). Ils
 * n'apparaissent PAS dans le formulaire (pas de ressaisie) mais leurs valeurs
 * sont conservées dans les données du document — ils figurent donc dans le PDF
 * et l'aperçu générés.
 */
const AUTO_FILL_KEYS: ReadonlySet<string> = new Set([
  'nomPrenoms', 'prenomsNom', 'nom', 'prenom', 'age', 'ageSecond', 'sexe', 'civilite',
  'tel', 'adresse', 'residence', 'profession', 'medecin',
  'date', 'faitAConakryLe', 'recuLe', 'imc',
])

/** Schéma réellement rendu : les champs auto-récupérables en sont retirés. */
const visibleFormSchema = computed<FormFieldSchema[]>(() => {
  const raw = props.documentType?.formSchema
  const schema: FormFieldSchema[] = Array.isArray(raw) ? raw : []
  return schema
    .map(f => {
      if (AUTO_FILL_KEYS.has(f.key)) return null
      if (Array.isArray(f.fields)) {
        return { ...f, fields: f.fields.filter(nested => !AUTO_FILL_KEYS.has(nested.key)) }
      }
      return f
    })
    .filter((f): f is FormFieldSchema => f !== null)
})

/**
 * Certaines informations sont disponibles dans le contexte patient : elles sont
 * injectées dans les données du document (comme les formulaires CRC) au lieu
 * d'être ressaisies. Les valeurs déjà présentes ne sont jamais écrasées.
 */
/** IMC dérivé du poids (kg) et de la taille (cm) — jamais saisi. */
function computeImc(poids: any, taille: any): number | undefined {
  const p = Number(poids)
  const t = Number(taille)
  if (!(p > 0) || !(t > 0)) return undefined
  return Math.round((p / Math.pow(t / 100, 2)) * 10) / 10
}

function applyAutofill() {
  if (props.readonly) return
  const patient = activePatient.value
  const rawSchema = props.documentType?.formSchema
  const schemaKeys = new Set((Array.isArray(rawSchema) ? rawSchema : []).map(f => f.key))
  if (schemaKeys.size === 0) return

  const fullName = patient ? `${patient.prenom ?? ''} ${patient.nom ?? ''}`.trim() : ''
  const dateValue = (props.document?.createdAt ?? new Date().toISOString()).slice(0, 10)

  const autoValues: Record<string, any> = {
    nomPrenoms: fullName,
    prenomsNom: fullName,
    nom: patient?.nom ?? '',
    prenom: patient?.prenom ?? '',
    age: age.value,
    ageSecond: age.value,
    sexe: patient?.civilite === 'M' ? 'M' : patient?.civilite ? 'F' : undefined,
    civilite: patient?.civilite === 'M' ? 'Mr' : patient?.civilite ? 'Mme' : undefined,
    tel: patient?.telephone ?? '',
    adresse: patient?.adresse ?? '',
    residence: patient?.adresse ?? '',
    profession: patient?.profession ?? '',
    medecin: patient?.medecin_traitant ?? '',
    date: dateValue,
    faitAConakryLe: dateValue,
    recuLe: dateValue,
    imc: computeImc(localFormData.value.poids, localFormData.value.taille),
  }

  for (const key of AUTO_FILL_KEYS) {
    if (!schemaKeys.has(key)) continue
    const value = autoValues[key]
    if (value == null || value === '') continue
    const current = localFormData.value[key]
    if (current == null || current === '') localFormData.value[key] = value
  }
}

const lettreBilanBioFetched = new Set<string>()
const bioAutofillPending = ref(false)
let bioAutofillRequest = 0
let bioAutofillInFlightKey: string | null = null

/**
 * Lettre bilan ophtalmo/cardio : récupère le dernier résultat bio (HbA1c + date
 * réalisée) pour préremplir les champs, sans écraser une saisie existante.
 * Les sections du formulaire attendent la fin du préremplissage avant d'être
 * montées pour que leur brouillon interne démarre avec les valeurs à jour.
 */
async function applyLettreBilanBioAutofill() {
  if (props.readonly || props.documentType?.code !== 'lettre-bilan-oph-cardio') {
    bioAutofillRequest++
    bioAutofillInFlightKey = null
    bioAutofillPending.value = false
    return
  }
  const pid = activePatient.value?.id
  if (!pid) {
    bioAutofillPending.value = false
    return
  }
  const key = String(props.document?.id ?? 'new')
  if (lettreBilanBioFetched.has(key)) {
    if (bioAutofillInFlightKey !== key) bioAutofillPending.value = false
    return
  }
  lettreBilanBioFetched.add(key)
  bioAutofillInFlightKey = key
  const req = ++bioAutofillRequest
  bioAutofillPending.value = true
  try {
    const results = await ipcInvoke<any[]>('exam-results:list-by-patient', { patientId: pid })
    if (req !== bioAutofillRequest) return
    const latest = latestBioValue((results ?? []) as any[], (name) => isHbA1c(String(name ?? '')))
    if (!latest) return
    const numeric = Number(String(latest.value ?? '').replace(',', '.').trim())
    if (Number.isFinite(numeric) && (localFormData.value.hba1c == null || localFormData.value.hba1c === '')) {
      localFormData.value.hba1c = numeric
    }
    const rawDate = latest.requestDate || latest.filledAt || latest.createdAt
    if (rawDate && (localFormData.value.dateRealisee == null || localFormData.value.dateRealisee === '')) {
      localFormData.value.dateRealisee = String(rawDate).slice(0, 10)
    }
  } catch {
    // silencieux : la saisie manuelle reste possible
  } finally {
    if (req === bioAutofillRequest) {
      bioAutofillPending.value = false
      bioAutofillInFlightKey = null
    }
  }
}

// L'IMC est recalculé dès que le poids ou la taille du document change.
watch(
  () => [localFormData.value.poids, localFormData.value.taille],
  ([poids, taille]) => {
    if (props.readonly) return
    const imc = computeImc(poids, taille)
    if (imc != null && localFormData.value.imc !== imc) {
      localFormData.value.imc = imc
    }
  },
)

const importedFileType = computed(() => {
  const path = props.document?.pdfPath
  if (!path) return 'unknown'
  const ext = path.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext ?? '')) return 'image'
  if (['doc', 'docx'].includes(ext ?? '')) return 'doc'
  return 'unknown'
})

// ─── Sections du formulaire (onglets + collapsibles + aperçu inline) ─────────
const activeTab = ref('')
const sectionComponents = ref<Record<string, InstanceType<typeof ClinicalDocSection>>>({})

/**
 * Découpe le schéma plat en sections : les champs `static` dont la clé commence
 * par `section_` sont les titres de section (générés par la migration 130).
 * Une section ne contenant que des textes inertes (`static` : avertissements,
 * consignes) n'est pas une section de saisie : elle est marquée `inert` et
 * rendue comme notice, sans contour collapsible ni aperçu.
 */
const formSections = computed(() => {
  const schema = visibleFormSchema.value
  const sections: {
    key: string
    label: string
    keys: string[]
    fields: FormFieldSchema[]
    inert: boolean
  }[] = []
  let current: {
    key: string
    label: string
    keys: string[]
    fields: FormFieldSchema[]
    inert: boolean
  } | null = null

  for (const field of schema) {
    const isSectionTitle = field.type === 'static' && (field.key ?? '').startsWith('section_')
    if (isSectionTitle) {
      current = { key: field.key, label: field.text || field.label || 'Section', keys: [], fields: [], inert: true }
      sections.push(current)
    } else {
      if (!current) {
        current = { key: '__document', label: props.documentType?.label || 'Document', keys: [], fields: [], inert: true }
        sections.push(current)
      }
      current.fields.push(field)
      current.keys.push(field.key)
      if (field.type !== 'static') current.inert = false
    }
  }
  return sections
})

/**
 * Onglets de navigation : les sections sans rapport sémantique sont placées
 * dans des onglets distincts, les sections liées restent ensemble en
 * sous-sections collapsibles (comme les onglets des formulaires CRH/CRC).
 * Une section absente de la configuration est isolée dans son propre onglet.
 */
const formTabs = computed(() => {
  const sections = formSections.value
  const groups = SECTION_GROUPS[props.documentType?.code ?? '']
  if (!groups) {
    return [{ key: '__all', label: props.documentType?.label || 'Document', sections }]
  }

  const sectionKeyOf = (s: { key: string }) =>
    s.key.startsWith('section_') ? s.key.slice('section_'.length) : ''
  const bySectionKey = new Map(sections.map(s => [sectionKeyOf(s), s]))
  const used = new Set<string>()
  const tabs: { key: string; label: string; sections: typeof sections }[] = []

  for (const group of groups) {
    const groupSections = group.sections
      .map(key => bySectionKey.get(key))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
    group.sections.forEach(key => used.add(key))
    if (groupSections.length > 0) {
      tabs.push({ key: `tab-${group.label}`, label: group.label, sections: groupSections })
    }
  }

  // Sections non configurées : isolées plutôt que mélangées.
  for (const section of sections) {
    if (used.has(sectionKeyOf(section))) continue
    tabs.push({ key: section.key, label: section.label, sections: [section] })
  }
  return tabs
})

// L'onglet actif doit toujours exister.
watch(formTabs, (tabs) => {
  if (!tabs.some(t => t.key === activeTab.value)) {
    activeTab.value = tabs[0]?.key ?? ''
  }
}, { immediate: true })

function registerSection(key: string, el: any) {
  if (el) sectionComponents.value[key] = el
  else delete sectionComponents.value[key]
}

const previewParams = computed(() =>
  props.document?.id ? { docId: props.document.id } : {}
)

/** Valide toutes les sections du formulaire (les onglets inactifs restent montés). */
async function validateForm(): Promise<boolean> {
  const results = await Promise.all(
    Object.values(sectionComponents.value).map(r => r?.validate?.() ?? true),
  )
  return results.every(Boolean)
}

function resetFormValidation() {
  Object.values(sectionComponents.value).forEach(r => r?.resetValidation?.())
}

// ─── Champs auto-récupérables (identité patient, date du contact) ────────────

const contactDisplay = computed(() => {
  return props.contactDisplay || `Contact #${props.document?.contactId || '?'}`
})

// When document changes, initialize local form data from document.formData
watch(
  () => props.document,
  (doc) => {
    if (doc) {
      localFormData.value = JSON.parse(JSON.stringify(doc.formData ?? {}))
      applyAutofill()
      void applyLettreBilanBioAutofill()
      nextTick(() => {
        resetFormValidation()
      })
    } else {
      localFormData.value = {}
    }
  },
  { immediate: true },
)

// Les types de documents peuvent arriver après le document (chargement async) :
// le pré-remplissage des champs auto-récupérables est réappliqué (jamais destructif).
watch(
  () => props.documentType,
  () => {
    if (props.document) {
      applyAutofill()
      void applyLettreBilanBioAutofill()
    }
  },
)

async function handleSave(formData: Record<string, any>) {
  emit('save', formData)
}

/** Aperçu HTML inline — même canal que la liste des documents du dossier. */
function handlePreview() {
  if (!props.document) return
  previewDialogRef.value?.open()
}

/** Téléchargement du PDF du document (canon d'export clinique). */
async function handleExportPdf() {
  if (!props.document) return
  pdfLoading.value = true
  try {
    const saved = await ipcInvoke<string>('clinical-documents:export-pdf', { docId: props.document.id })
    ElMessage.success(`Fichier enregistré : ${saved}`)
  } catch {
    // ipcInvoke already surfaces the error toast
  } finally {
    pdfLoading.value = false
  }
}

async function handleSaveDraft() {
  if (!props.document) return

  // Validate form (toutes les sections)
  const valid = await validateForm()
  if (!valid) {
    ElMessage.warning('Veuillez corriger les erreurs avant d\'enregistrer.')
    return
  }

  saving.value = true
  emit('save', { ...localFormData.value })
  saving.value = false
}

async function handleSign() {
  if (!props.document) return

  // For CRH/CRC Diabète, CRC Obésité and Ordonnance Libre, signing is handled by the dedicated form
  if (['CRH_DIABETE', 'CRC_DIABETE', 'CRC_OBESITE', 'CRC_GESTA', 'ORDONNANCE_LIBRE'].includes(props.documentType?.code ?? '')) {
    emit('sign')
    return
  }

  // Validate form first for dynamic forms (toutes les sections)
  const valid = await validateForm()
  if (!valid) {
    ElMessage.warning('Veuillez corriger les erreurs avant de signer.')
    return
  }

  try {
    const resigning = props.document?.status === 'signed'
    await ElMessageBox.confirm(
      resigning
        ? 'Resigner ce document ? L\'ancienne signature sera écrasée.'
        : 'Êtes-vous sûr de vouloir signer ce document ?',
      resigning ? 'Re-signature' : 'Confirmation de signature',
      {
        confirmButtonText: resigning ? 'Resigner' : 'Signer',
        cancelButtonText: 'Annuler',
        type: 'warning',
      },
    )
    signing.value = true
    emit('save', { ...localFormData.value })
    await nextTick()
    emit('sign')
    signing.value = false
  } catch {
    // User cancelled
  }
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }) + ' ' + d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
</script>

<style scoped lang="scss">
.doc-form {
  padding: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.doc-form--fill {
  padding: 4px 20px 20px;
}

.doc-form__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.doc-form__header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.doc-form__title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 0;
}

.doc-form__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--cde-border);
}

.doc-form__meta-item {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.doc-form__body {
  flex: 1;
  overflow-y: auto;
}

.doc-form__body--imported {
  display: flex;
  align-items: center;
  justify-content: center;
}

.doc-form__pdf-viewer {
  width: 100%;
  height: 100%;
  min-height: 500px;
  border: none;
  border-radius: 4px;
}

.doc-form__image-viewer {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  margin: 0 auto;
  display: block;
  border-radius: 4px;
}

.doc-form__imported-filename {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-top: 8px;
}

.doc-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--cde-border);
  margin-top: 16px;
}

.doc-form__tabs {
  :deep(.el-tabs__content) {
    padding: 16px 0 0;
  }

  :deep(.el-tabs__header) {
    margin-bottom: 0;
  }

  .tab-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
}
</style>
