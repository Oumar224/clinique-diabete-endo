<template>
  <ExamensComplementairesTab
    :data="data"
    :patient-id="ctx.patientId"
    :field-meta="ctx.fieldMeta"
    :readonly="ctx.readonly"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import ExamensComplementairesTab from '../ExamensComplementairesTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
