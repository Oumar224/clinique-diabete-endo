<template>
  <div class="admin-doc-form">
    <div class="admin-doc-form__fields">
      <div class="cde-filter admin-doc-form__filter">
        <span class="cde-filter__label">Objet</span>
        <el-select
          v-model="localSubject"
          class="admin-doc-form__subject"
          filterable
          allow-create
          default-first-option
          placeholder="Saisissez ou choisissez un objet"
          aria-label="Objet du document"
          @change="onSubjectChange"
        >
          <el-option
            v-for="t in types"
            :key="t.id"
            :label="t.label"
            :value="t.label"
          />
          <el-option label="Autre" :value="AUTRE_SUBJECT_VALUE" />
        </el-select>
        <span class="admin-doc-form__hint">
          Choisissez un type ou saisissez un objet librement (aucun type associé).
        </span>
      </div>

      <div class="cde-filter admin-doc-form__filter admin-doc-form__filter--content">
        <span class="cde-filter__label">Contenu</span>
        <RichTextEditor v-model="localBodyHtml" :readonly="readonly" :rows="14" />
      </div>
    </div>

    <div class="admin-doc-form__footer">
      <template v-if="!readonly">
        <el-button type="primary" :loading="saving" @click="handleSave">
          Enregistrer le brouillon
        </el-button>
        <el-button @click="emit('preview')">Aperçu PDF</el-button>
        <el-button type="success" :loading="saving" @click="emit('sign')">Signer</el-button>
      </template>
      <template v-else>
        <el-button type="primary" @click="emit('preview')">Aperçu PDF</el-button>
        <el-button @click="emit('download')">Télécharger PDF</el-button>
        <el-button @click="emit('close')">Fermer</el-button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import RichTextEditor from '@/components/patients/RichTextEditor.vue'
import type {
  AdministrativeDocumentDTO,
  AdministrativeDocumentTypeDTO,
} from '@/composables/useAdministrativeDocuments'

const props = defineProps<{
  document: AdministrativeDocumentDTO | null
  types: AdministrativeDocumentTypeDTO[]
  readonly: boolean
}>()

const emit = defineEmits<{
  save: [payload: { subject: string; typeCode: string | null; bodyHtml: string }]
  sign: []
  close: []
  preview: []
  download: []
}>()

const localSubject = ref<string>(props.document?.subject ?? '')
const localBodyHtml = ref<string>(props.document?.bodyHtml ?? '')
const localTypeCode = ref<string | null>(props.document?.typeCode ?? null)
const saving = ref(false)

const AUTRE_SUBJECT_VALUE = '__autre__'

function onSubjectChange(value: string): void {
  if (value === AUTRE_SUBJECT_VALUE) {
    // « Autre » : objet libre, aucun type associé (ne pas stocker le libellé « Autre »).
    localSubject.value = ''
    localTypeCode.value = null
    return
  }
  const type = props.types.find((t) => t.label === value)
  localTypeCode.value = type ? type.code : null
}

function handleSave(): void {
  saving.value = true
  emit('save', {
    subject: localSubject.value,
    typeCode: localTypeCode.value,
    bodyHtml: localBodyHtml.value,
  })
  saving.value = false
}

defineExpose({ localSubject, localBodyHtml, localTypeCode })
</script>

<style scoped>
.admin-doc-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  max-width: 1100px;
  margin: 0 auto;
  padding: 16px 24px 32px;
}

.admin-doc-form__fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.admin-doc-form__filter {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.admin-doc-form__subject {
  width: 100%;
}

.admin-doc-form__hint {
  font-size: 11px;
  color: var(--cde-muted);
}

.admin-doc-form__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 10px;
  border-top: 1px solid var(--cde-border);
}
</style>
