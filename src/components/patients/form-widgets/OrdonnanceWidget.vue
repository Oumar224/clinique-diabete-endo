<template>
  <OrdonnanceSortieTab
    :data="data"
    :readonly="ctx.readonly"
    :field-meta="ctx.fieldMeta"
    :patient-id="ctx.patientId"
    :date-entree="ctx.formData?.admission?.dateEntree"
    @change="ctx.notifyChange"
    @generate="onGenerate"
    @generate-item="onGenerateItem"
  />
</template>

<script setup lang="ts">
import OrdonnanceSortieTab from '../OrdonnanceSortieTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()

// Generation of standalone ordonnances is owned by the host application;
// the adapter only reports the intent so no CRH business logic is duplicated.
const emit = defineEmits<{
  generate: [categorie: string]
  'generate-item': [payload: { categorie: string; key: string }]
}>()

function onGenerate(categorie: string) { emit('generate', categorie) }
function onGenerateItem(payload: { categorie: string; key: string }) { emit('generate-item', payload) }
</script>
