<template>
  <SortieTab
    :data="data"
    :field-meta="ctx.fieldMeta"
    :readonly="ctx.readonly"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import SortieTab from '../SortieTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
