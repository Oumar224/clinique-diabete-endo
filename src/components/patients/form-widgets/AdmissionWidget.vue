<template>
  <AdmissionTab
    :data="data"
    :readonly="ctx.readonly"
    :field-meta="ctx.fieldMeta"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import AdmissionTab from '../AdmissionTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
