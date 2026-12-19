<template>
  <!-- Section inerte : phrases d'avertissement / consignes (pas de saisie) -->
  <div v-if="inert" class="doc-section__notices">
    <DynamicFormRenderer
      :ref="el => registerRendererRef(el)"
      :model-value="{}"
      :schema="fields"
      :disabled="readonly"
    />
  </div>

  <!-- Sous-section collapsible (même composant que les formulaires CRH/CRC) -->
  <StagedCollapsibleSection
    v-if="!inert"
    :ref="el => registerSectionRef(el)"
    :title="label"
    :keys="keys"
    :model-value="modelValue"
    :readonly="readonly"
    :default-open="defaultOpen"
    @save="emit('save')"
  >
    <template #default="{ draft }">
      <DynamicFormRenderer
        :ref="el => registerRendererRef(el)"
        :model-value="draft"
        :schema="fields"
        :disabled="readonly"
        @update:model-value="onDraftUpdate(draft, $event)"
      />
    </template>
  </StagedCollapsibleSection>

  <!-- Aperçu inline de la sous-section (lecture seule, comme CRH) -->
  <div v-if="!inert" class="section-preview">
    <FormPreview
      :title="label"
      variant="compact"
      :fields="previewFields"
      @edit="open"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FormFieldSchema } from '@/composables/useClinicalDocuments'
import DynamicFormRenderer from './DynamicFormRenderer.vue'
import StagedCollapsibleSection from '@/components/common/StagedCollapsibleSection.vue'
import FormPreview from '@/components/common/FormPreview.vue'
import type { FormPreviewField } from '@/components/common/FormPreview.vue'

const props = defineProps<{
  label: string
  /** Clés des champs de la section (pour le brouillon de StagedCollapsibleSection). */
  keys: string[]
  /** Champs rendus dans la section. */
  fields: FormFieldSchema[]
  /** Données complètes du document (le brouillon ne porte que les clés de la section). */
  modelValue: Record<string, any>
  readonly?: boolean
  defaultOpen?: boolean
  /** Section sans champ de saisie (avertissements) : rendue en notice inline. */
  inert?: boolean
}>()

const emit = defineEmits<{ save: [] }>()

const sectionRef = ref<any>(null)
const rendererRef = ref<InstanceType<typeof DynamicFormRenderer> | null>(null)

function registerSectionRef(el: any) {
  sectionRef.value = el
}

function registerRendererRef(el: any) {
  rendererRef.value = el
}

/** Le rendu dynamique écrit dans le brouillon de la section. */
function onDraftUpdate(draft: Record<string, any>, value: Record<string, any>) {
  for (const key of Object.keys(value)) draft[key] = value[key]
}

function open() {
  sectionRef.value?.open()
}

async function validate(): Promise<boolean> {
  return (await rendererRef.value?.validate?.()) ?? true
}

function resetValidation() {
  rendererRef.value?.resetValidation?.()
}

/** Mise en forme des valeurs pour l'aperçu (dates FR, listes, booléens…). */
function previewValue(value: any): string | number | boolean | null {
  if (value == null || value === '') return null
  if (Array.isArray(value)) {
    return value
      .map(item =>
        typeof item === 'object' && item !== null
          ? Object.entries(item)
              .filter(([, v]) => v != null && v !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ')
          : String(item),
      )
      .join(' · ')
  }
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  if (typeof value === 'object') return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const d = new Date(value.includes('T') ? value : `${value.slice(0, 10)}T00:00:00`)
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('fr-FR')
  }
  return value as string | number
}

/** Champs de l'aperçu inline (hors textes inertes). */
const previewFields = computed<FormPreviewField[]>(() =>
  props.fields
    .filter(f => f.type !== 'static')
    .map(f => ({
      label: (f.label ?? f.key) as string,
      value: previewValue(props.modelValue[f.key]),
      key: f.key,
    })),
)

defineExpose({ open, validate, resetValidation })
</script>

<style scoped>
.section-preview {
  margin: 8px 0 16px;
}

.doc-section__notices {
  margin-bottom: 16px;
}
</style>