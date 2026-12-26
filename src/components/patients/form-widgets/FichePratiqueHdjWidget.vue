<template>
  <FichePratiqueHdjForm
    :model-value="ctx.formData"
    :readonly="ctx.readonly"
    :resigning="ctx.resigning"
    :hide-header="ctx.hideHeader"
    :contact-id="ctx.contactId"
    :contact-display="ctx.contactDisplay"
    :document-id="ctx.documentId"
    :document-created-at="ctx.documentCreatedAt"
    @update:model-value="$emit('update:modelValue', $event)"
    @save="$emit('save', $event)"
    @sign="$emit('sign')"
    @close="$emit('close')"
  />
</template>

<script setup lang="ts">
import FichePratiqueHdjForm from '../FichePratiqueHdjForm.vue'
import { useClinicalWidgetContext } from './context'

const ctx = useClinicalWidgetContext()

defineEmits<{
  'update:modelValue': [value: Record<string, any>]
  save: [formData: Record<string, any>]
  sign: []
  close: []
}>()
</script>

