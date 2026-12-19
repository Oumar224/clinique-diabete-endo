<template>
  <FicheDiabeteTab
    :data="data"
    :sexe="ctx.sexe"
    :age="ctx.age"
    :date-entree="ctx.formData?.admission?.dateEntree || ''"
    :examen-physique="ctx.formData?.bilanInitial?.examenPhysique || {}"
    :bilan-initial="ctx.formData?.bilanInitial || null"
    :examens-complementaires="ctx.formData?.examensComplementaires || null"
    :field-meta="ctx.fieldMeta"
    :patient-id="ctx.patientId"
    @change="ctx.notifyChange"
    @open-history="ctx.openHistory"
    @open-multi-history="ctx.openMultiHistory"
  />
</template>

<script setup lang="ts">
import FicheDiabeteTab from '../FicheDiabeteTab.vue'
import { useClinicalWidgetContext } from './context'

defineProps<{ data: any }>()
const ctx = useClinicalWidgetContext()
</script>
