<template>
  <el-dialog
    v-model="visible"
    title="Modifier le montant de la facture"
    width="520px"
    :close-on-click-modal="false"
  >
    <el-descriptions
      v-if="demande"
      :column="1"
      border
      size="small"
      class="labo-montant__resume"
    >
      <el-descriptions-item label="N°">
        {{ demande.numero || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="Patient">
        {{ patientLabel }}
      </el-descriptions-item>
      <el-descriptions-item label="Analyses">
        {{ analysesLabel }}
      </el-descriptions-item>
      <el-descriptions-item label="Montant total actuel">
        {{ formatMontant(demande.montantBrut ?? demande.montant ?? 0) }} GNF
      </el-descriptions-item>
      <el-descriptions-item label="Remise actuelle">
        {{ formatMontant(demande.remisePct ?? 0) }} %
      </el-descriptions-item>
      <el-descriptions-item label="Montant total avec remise actuel">
        {{ formatMontant(demande.montant ?? 0) }} GNF
      </el-descriptions-item>
    </el-descriptions>

    <el-form
      label-position="top"
      class="labo-montant__form"
    >
      <el-form-item
        label="Montant total (GNF)"
        required
      >
        <el-input-number
          v-model="nouveauMontant"
          :min="0"
          :step="500"
          controls-position="right"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="Remise (%)">
        <el-input-number
          v-model="remisePct"
          :min="0"
          :max="100"
          :step="1"
          :precision="2"
          controls-position="right"
          style="width: 100%"
        />
      </el-form-item>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        :title="`Montant total avec remise : ${formatMontant(montantNet)} GNF`"
        class="labo-montant__net"
      />
    </el-form>

    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="Le montant ne pourra plus être modifié dès qu'un encaissement aura été enregistré."
    />

    <template #footer>
      <el-button @click="visible = false">
        Annuler
      </el-button>
      <el-button
        type="primary"
        :loading="saving"
        :disabled="!montantValide || !remiseValide"
        @click="save"
      >
        Enregistrer
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useLaboratoire, type LaboDemande } from '@/composables/useLaboratoire'

const props = defineProps<{
  modelValue: boolean
  demande: LaboDemande | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const { updateMontant, error, examens, fetchExamens } = useLaboratoire()

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const nouveauMontant = ref<number | null>(0)
const remisePct = ref<number>(0)
const saving = ref(false)

/** Un champ vidé (`null`) n'est pas un montant : on refuse d'écrire 0 par accident. */
const montantValide = computed(() => (
  typeof nouveauMontant.value === 'number'
  && Number.isFinite(nouveauMontant.value)
  && nouveauMontant.value >= 0
))

const remiseValide = computed(() => (
  typeof remisePct.value === 'number'
  && Number.isFinite(remisePct.value)
  && remisePct.value >= 0
  && remisePct.value <= 100
))

const montantNet = computed(() => Math.round(
  (typeof nouveauMontant.value === 'number' && Number.isFinite(nouveauMontant.value) ? nouveauMontant.value : 0)
  * (1 - (remiseValide.value ? remisePct.value : 0) / 100),
))

const patientLabel = computed(() => {
  const demande = props.demande
  if (!demande) return '—'
  if (demande.patientExterne) {
    return `${demande.externePrenom ?? ''} ${demande.externeNom ?? ''}`.trim() || '—'
  }
  return `${demande.patientPrenom ?? ''} ${demande.patientNom ?? ''}`.trim() || '—'
})

/** Toutes les analyses facturées, pas seulement la première. */
const analysesLabel = computed(() => {
  const ids = props.demande?.examIds ?? []
  if (ids.length > 0) {
    const labels = ids
      .map((id) => examens.value.find((examen) => examen.id === id)?.name)
      .filter((label): label is string => Boolean(label))
    if (labels.length > 0) return labels.join(', ')
  }
  return props.demande?.examenLabel || '—'
})

function formatMontant(value: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.round(value))
}

/** Réinitialise la saisie à chaque ouverture du dialogue. */
watch(
  () => [props.modelValue, props.demande] as const,
  ([open]) => {
    if (!open) return
    nouveauMontant.value = props.demande?.montantBrut ?? props.demande?.montant ?? 0
    remisePct.value = props.demande?.remisePct ?? 0
    if (props.demande?.examIds?.length) void fetchExamens()
  },
  { immediate: true },
)

async function save(): Promise<void> {
  const demande = props.demande
  if (!demande?.id) return
  if (!montantValide.value) {
    ElMessage.warning('Saisissez un montant valide')
    return
  }
  if (!remiseValide.value) {
    ElMessage.warning('La remise doit être comprise entre 0 et 100 %')
    return
  }

  saving.value = true
  try {
    const updated = await updateMontant(demande.id, nouveauMontant.value as number, remisePct.value)
    if (!updated) {
      ElMessage.error(error.value ?? 'Échec de la mise à jour')
      return
    }
    ElMessage.success('Montant mis à jour')
    emit('saved')
    visible.value = false
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.labo-montant__resume {
  margin-bottom: 14px;
}

.labo-montant__form {
  margin-bottom: 4px;
}
</style>
