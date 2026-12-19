<template>
  <ModeVieAtcdTab
    :data="data"
    :field-meta="ctx.fieldMeta"
    @change="ctx.notifyChange"
  />
</template>

<script setup lang="ts">
import ModeVieAtcdTab from '../ModeVieAtcdTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
