<template>
  <EvolutionMedicaleTab
    :data="data"
    :field-meta="ctx.fieldMeta"
    :patient-id="ctx.patientId"
    :readonly="ctx.readonly"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import EvolutionMedicaleTab from '../EvolutionMedicaleTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
