<template>
  <AnnexeTab
    :document-id="ctx.documentId"
    :readonly="ctx.readonly"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import AnnexeTab from '../AnnexeTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
