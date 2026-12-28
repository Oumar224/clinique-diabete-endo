<template>
  <HtmlPreviewDialog
    ref="previewRef"
    title="Résultat d’examens — Laboratoire"
    channel="export:labo-resultat-preview"
    download-channel="export:labo-resultat-pdf"
    :params="params"
    orientation="portrait"
  />
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'

const previewRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const params = ref<{ id: number }>({ id: 0 })

/** Ouvre l'aperçu du résultat de la demande de laboratoire `id`. */
async function open(id: number): Promise<void> {
  if (!id) return
  params.value = { id }
  await nextTick()
  previewRef.value?.open()
}

defineExpose({ open })
</script>
