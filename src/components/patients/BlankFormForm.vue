<template>
  <div class="cde-blank-form">
    <div class="cde-blank-form__header">
      <h2 class="cde-blank-form__title">{{ template?.label ?? 'Formulaire' }}</h2>
      <el-tag :type="readonly ? 'success' : 'warning'" size="small" effect="light">
        {{ readonly ? 'Signé' : 'Brouillon' }}
      </el-tag>
    </div>

    <el-empty v-if="!template" description="Modèle introuvable" :image-size="80" />

    <template v-else>
      <div class="cde-blank-form__body">
        <section
          v-for="(section, sectionIndex) in template.formSchema.sections"
          :key="section.key"
          class="cde-blank-form__section"
        >
          <h3 v-if="section.title" class="cde-blank-form__section-title">{{ section.title }}</h3>
          <DynamicFormRenderer
            :ref="(el) => setRendererRef(el, sectionIndex)"
            v-model="formData"
            :schema="schemaForSection(section)"
            :disabled="readonly"
          />
        </section>
      </div>

      <div class="cde-blank-form__actions">
        <template v-if="!readonly">
          <el-button :loading="saving" @click="handleSave">Enregistrer le brouillon</el-button>
          <el-button @click="$emit('preview')">Aperçu PDF</el-button>
          <el-button type="primary" :loading="saving" @click="handleSign">Signer</el-button>
        </template>
        <template v-else>
          <el-button @click="$emit('preview')">Aperçu PDF</el-button>
          <el-button type="primary" @click="$emit('download')">Télécharger PDF</el-button>
        </template>
        <el-button text @click="$emit('close')">Fermer</el-button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import DynamicFormRenderer from './DynamicFormRenderer.vue'
import { usePatientContext } from '@/composables/usePatientContext'
import type {
  BlankFormDocumentDto,
  BlankFormFieldSchema,
  BlankFormSectionSchema,
  BlankFormTemplateDto,
} from '@/composables/useBlankForms'

const props = defineProps<{
  document: BlankFormDocumentDto | null
  template: BlankFormTemplateDto | null
  readonly: boolean
}>()

const emit = defineEmits<{
  save: [formData: Record<string, unknown>]
  sign: [formData: Record<string, unknown>]
  close: []
  preview: []
  download: []
}>()

const { activePatient, age } = usePatientContext()
const formData = ref<Record<string, unknown>>({})
const saving = ref(false)
const rendererRefs = ref<Array<any | null>>([])

function allFields(template: BlankFormTemplateDto) {
  return template.formSchema.sections.flatMap((section) => section.fields)
}

/**
 * Insulin-protocol schemas carry a `typeInsuline` select whose defaultValue
 * discriminates LENTE vs SEMI-LENTE, but the schema/basal fields are fixed per
 * template. Render it as an inert line so it cannot be changed into a
 * mislabeled document; formData.typeInsuline stays prefilled from its
 * defaultValue (the prefill watcher reads the untouched template schema).
 */
function schemaForSection(section: BlankFormSectionSchema): BlankFormFieldSchema[] {
  if (!props.template?.code.startsWith('protocole-insuline-')) {
    return section.fields
  }
  return section.fields.map((field) =>
    field.key === 'typeInsuline'
      ? {
          ...field,
          type: 'static' as const,
          text: `Type d’insuline : ${String(field.defaultValue ?? '')}`,
        }
      : field,
  )
}

watch(
  // Identity only (no deep traversal): a nested mutation of the template or of
  // document.formData must never clobber what the user is currently typing.
  // The document object reference is used rather than just its id so that a
  // replacement DTO from the parent also acknowledges an in-flight save.
  [() => props.document, () => props.template?.id],
  () => {
    // The parent handing us a new document/template is the acknowledgement
    // that a save/sign landed. Release the lock here, never after emit().
    saving.value = false
    const data: Record<string, unknown> = { ...(props.document?.formData ?? {}) }
    // The real flow always hands us a document (a draft created with `{}`).
    // Prefill a brand-new blank draft just like a missing document, but never
    // touch a draft that already carries stored answers.
    const isNewBlankDraft =
      !props.document ||
      (props.document.status === 'draft' &&
        Object.keys(props.document.formData ?? {}).length === 0)
    if (isNewBlankDraft && props.template) {
      const today = new Date().toISOString().slice(0, 10)
      const prefill: Record<string, unknown> = {
        nom: activePatient.value?.nom ?? '',
        prenom: activePatient.value?.prenom ?? '',
        age: age.value,
        ageSecond: age.value,
        date: today,
      }
      for (const field of allFields(props.template)) {
        if (field.defaultValue !== undefined && data[field.key] === undefined) {
          data[field.key] = field.defaultValue
        }
        if (
          prefill[field.key] !== undefined &&
          data[field.key] === undefined &&
          field.defaultValue === undefined
        ) {
          data[field.key] = prefill[field.key]
        }
      }
    }
    formData.value = data
  },
  { immediate: true },
)

function setRendererRef(el: any, index: number) {
  rendererRefs.value[index] = el
}

async function validateAll(): Promise<boolean> {
  for (const renderer of rendererRefs.value) {
    if (renderer && !(await renderer.validate())) return false
  }
  return true
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  // Draft saves are intentionally unvalidated: create/update accept partial
  // data. Only signing requires every required field to be valid.
  saving.value = true
  emit('save', { ...formData.value })
}

async function handleSign(): Promise<void> {
  if (saving.value) return
  if (!(await validateAll())) {
    ElMessage.warning('Veuillez corriger les champs requis avant de signer.')
    return
  }
  try {
    await ElMessageBox.confirm(
      'Signer et verrouiller ce formulaire ? Il ne pourra plus être modifié.',
      'Signature',
      { type: 'warning', confirmButtonText: 'Signer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  saving.value = true
  // Only emit `sign`: the parent saves these very fields first, then signs.
  // Emitting `save` here would race with the signature on the same document.
  emit('sign', { ...formData.value })
}

function releaseSaving(): void {
  saving.value = false
}

defineExpose({ releaseSaving })
</script>

<style scoped>
.cde-blank-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  height: 100%;
}

.cde-blank-form__header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cde-blank-form__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--cde-text, #12211F);
}

.cde-blank-form__body {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.cde-blank-form__section {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--cde-border);
}

.cde-blank-form__section-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.cde-blank-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--cde-border);
}
</style>
