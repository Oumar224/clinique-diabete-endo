<template>
  <el-dialog
    v-model="visible"
    title="Nouveau document"
    width="520px"
    :close-on-click-modal="false"
    destroy-on-close
    class="ordonnance-create-dialog"
  >
    <p class="ordonnance-create__hint">
      Choisissez le document à créer pour ce patient. Il s'ouvrira dans le formulaire dynamique.
    </p>
    <el-form label-position="top" size="small" @submit.prevent>
      <el-form-item label="Type de document">
        <el-select
          v-model="selectedCode"
          placeholder="Sélectionner un type"
          style="width: 100%"
          :loading="loadingTypes"
        >
          <el-option
            v-for="type in creatableTypes"
            :key="type.code"
            :label="type.label"
            :value="type.code"
          />
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">Annuler</el-button>
      <el-button
        type="primary"
        :loading="creating"
        :disabled="!selectedCode || !patientId"
        @click="handleCreate"
      >
        Créer et ouvrir
      </el-button>
    </template>
  </el-dialog>

  <el-dialog
    v-model="formVisible"
    :title="docType?.label || 'Document'"
    fullscreen
    destroy-on-close
    class="ordonnance-create__form-dialog"
    @closed="onFormClosed"
  >
    <ClinicalDocForm
      v-if="doc && docType"
      :document="doc"
      :document-type="docType"
      :readonly="doc.status === 'signed'"
      :contact-display="patientDisplay || contactDisplayFallback"
      @save="onSave"
      @sign="onSign"
      @close="closeForm"
    />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import ClinicalDocForm from '@/components/patients/ClinicalDocForm.vue'
import {
  useClinicalDocuments,
  type ClinicalDocumentDTO,
  type ClinicalDocumentTypeDTO,
} from '@/composables/useClinicalDocuments'
import { useEncounters } from '@/composables/useEncounters'
import { useAuth } from '@/composables/useAuth'

/** Types créables depuis la page Ordonnances (Lot 2 : ordonnance libre + protocoles insuline). */
const CREATABLE_CODES = [
  'ORDONNANCE_LIBRE',
  'protocole-insuline-lente',
  'protocole-insuline-semi-lente',
] as const

const props = defineProps<{
  modelValue: boolean
  patientId: number | null
  patientDisplay?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  created: []
}>()

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const {
  documentTypes,
  fetchDocumentTypes,
  createDocument,
  updateDocumentData,
  signDocument,
} = useClinicalDocuments()
const { listEncountersByPatient } = useEncounters()
const { user } = useAuth()

const selectedCode = ref<string>('ORDONNANCE_LIBRE')
const loadingTypes = ref(false)
const creating = ref(false)
const formVisible = ref(false)
const doc = ref<ClinicalDocumentDTO | null>(null)
const docType = ref<ClinicalDocumentTypeDTO | null>(null)
const latestFormData = ref<Record<string, any> | null>(null)
const contactLabel = ref<string | null>(null)

const creatableTypes = computed(() =>
  (documentTypes.value ?? []).filter(
    (type) => type.isActive !== false && (CREATABLE_CODES as readonly string[]).includes(type.code),
  ),
)

const contactDisplayFallback = computed(() => contactLabel.value || undefined)

async function loadTypes(): Promise<void> {
  loadingTypes.value = true
  try {
    await fetchDocumentTypes(true)
  } finally {
    loadingTypes.value = false
  }
}

watch(visible, async (open) => {
  if (!open) return
  selectedCode.value = 'ORDONNANCE_LIBRE'
  doc.value = null
  docType.value = null
  latestFormData.value = null
  await loadTypes()
  if (creatableTypes.value.length > 0 && !creatableTypes.value.some(t => t.code === selectedCode.value)) {
    selectedCode.value = creatableTypes.value[0].code
  }
})

async function handleCreate(): Promise<void> {
  if (!props.patientId || !selectedCode.value || creating.value) return
  creating.value = true
  try {
    const type = documentTypes.value.find(t => t.code === selectedCode.value && t.isActive !== false)
    if (!type) {
      ElMessage.warning('Type de document introuvable.')
      return
    }
    const encounters = await listEncountersByPatient(props.patientId, 'active')
    const contact = encounters[0]
    if (!contact?.id) {
      ElMessage.warning('Aucun contact actif pour ce patient. Créez d’abord un contact dans le dossier.')
      return
    }
    const createdBy = user.value?.id != null ? String(user.value.id) : ''
    const created = await createDocument(
      type.id,
      String(contact.id),
      String(contact.service_id ?? ''),
      createdBy,
    )
    if (!created) return
    doc.value = created
    docType.value = type
    latestFormData.value = JSON.parse(JSON.stringify(created.formData ?? {}))
    contactLabel.value = [props.patientDisplay, type.label].filter(Boolean).join(' — ') || null
    visible.value = false
    formVisible.value = true
  } finally {
    creating.value = false
  }
}

async function onSave(formData: Record<string, any>): Promise<void> {
  if (!doc.value) return
  latestFormData.value = JSON.parse(JSON.stringify(formData ?? {}))
  const ok = await updateDocumentData(doc.value.id, formData)
  if (ok) {
    doc.value = { ...doc.value, formData }
    emit('created')
  }
}

async function onSign(): Promise<void> {
  if (!doc.value) return
  const data = latestFormData.value ?? doc.value.formData ?? {}
  if (!(await updateDocumentData(doc.value.id, data))) return
  const userId = user.value?.id != null ? String(user.value.id) : ''
  if (!(await signDocument(doc.value.id, userId))) return
  doc.value = { ...doc.value, status: 'signed', formData: data }
  emit('created')
  closeForm()
}

function closeForm(): void {
  formVisible.value = false
}

function onFormClosed(): void {
  if (doc.value) emit('created')
  doc.value = null
  docType.value = null
  latestFormData.value = null
  contactLabel.value = null
}
</script>

<style scoped>
.ordonnance-create__hint {
  margin: 0 0 12px;
  color: var(--cde-muted);
  font-size: 12px;
}
</style>
