<template>
  <BilanInitialTab
    :data="data"
    :field-meta="ctx.fieldMeta"
    :patient-id="ctx.patientId"
    :date-debut="ctx.formData?.admission?.dateEntree"
    :date-fin="ctx.formData?.sortie?.dateSortie"
    :link-vital-check="true"
    :readonly="ctx.readonly"
    @change="ctx.notifyChange"
    @open-history="ctx.openHistory"
    @open-multi-history="ctx.openMultiHistory"
  />
</template>

<script setup lang="ts">
import BilanInitialTab from '../BilanInitialTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
