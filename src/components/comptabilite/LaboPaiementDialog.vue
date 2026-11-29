<template>
  <el-dialog
    v-model="visible"
    class="cde-dialog"
    title="Encaisser une facture laboratoire"
    width="460px"
    :close-on-click-modal="false"
  >
    <div class="labo-paiement__recap">
      <span class="labo-paiement__numero">{{ form.numero || '—' }}</span>
      <span class="labo-paiement__patient">
        {{ form.patient }}
        <span
          v-if="form.externe"
          class="cde-badge cde-badge--warning labo-paiement__externe"
        >Externe</span>
      </span>
      <span class="cde-danger">Reste : {{ formatMontant(form.reste) }} GNF</span>
    </div>

    <el-form
      label-position="top"
      :model="form"
    >
      <el-form-item label="Mode de règlement">
        <el-select
          v-model="form.modePaiement"
          class="labo-paiement__field"
          aria-label="Mode de règlement"
        >
          <el-option
            v-for="mode in LABO_MODES_PAIEMENT"
            :key="mode"
            :label="LABO_MODE_PAIEMENT_LABEL[mode]"
            :value="mode"
          />
        </el-select>
      </el-form-item>
      <el-form-item
        v-if="form.modePaiement !== 'exonere'"
        label="Montant encaissé (GNF)"
        :error="montantError"
      >
        <el-input-number
          v-model="form.montant"
          class="labo-paiement__field"
          :min="1"
          :max="form.reste"
          :step="1000"
          controls-position="right"
          aria-label="Montant encaissé en francs guinéens"
          @change="montantError = ''"
        />
        <span class="labo-paiement__hint">Maximum : {{ formatMontant(form.reste) }} GNF</span>
      </el-form-item>
      <el-form-item label="Date du règlement">
        <el-date-picker
          v-model="form.datePaiement"
          class="labo-paiement__field"
          type="date"
          value-format="YYYY-MM-DD"
          :clearable="false"
        />
      </el-form-item>
      <el-form-item label="Référence (facultatif)">
        <el-input
          v-model="form.reference"
          maxlength="60"
          placeholder="Reçu, transaction…"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">
        Annuler
      </el-button>
      <el-button
        type="primary"
        :loading="saving"
        @click="valider"
      >
        Enregistrer
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { formatMontant } from '@/components/comptabilite/format'
import {
  LABO_MODE_PAIEMENT_LABEL,
  LABO_MODES_PAIEMENT,
  useLaboratoireComptabilite,
  type LaboModePaiement,
} from '@/composables/useLaboratoireComptabilite'
import type { LaboFactureComptable } from '@/composables/useLaboFactures'

const emit = defineEmits<{ paid: [] }>()

const { saving, encaisser } = useLaboratoireComptabilite()

const visible = ref(false)
const montantError = ref('')
const form = reactive({
  id: 0,
  numero: '',
  patient: '',
  externe: false,
  reste: 0,
  montant: 0,
  modePaiement: 'espece' as LaboModePaiement,
  datePaiement: today(),
  reference: '',
})

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Ouvre le dialogue pour une facture laboratoire donnée. */
function open(
  facture: Pick<LaboFactureComptable, 'id' | 'numero' | 'patient' | 'patientExterne' | 'reste'>,
): void {
  form.id = facture.id
  form.numero = facture.numero ?? ''
  form.patient = facture.patient
  form.externe = facture.patientExterne
  form.reste = facture.reste
  form.montant = facture.reste
  form.modePaiement = 'espece'
  form.datePaiement = today()
  form.reference = ''
  montantError.value = ''
  visible.value = true
}

async function valider(): Promise<void> {
  const exonere = form.modePaiement === 'exonere'
  montantError.value = ''
  if (!exonere) {
    if (!Number.isFinite(form.montant) || form.montant <= 0) {
      montantError.value = 'Le montant doit être strictement positif.'
      return
    }
    if (form.montant > form.reste) {
      montantError.value = `Le montant ne peut pas dépasser ${formatMontant(form.reste)} GNF.`
      return
    }
  }

  try {
    await encaisser({
      id: form.id,
      montant: form.montant,
      modePaiement: form.modePaiement,
      datePaiement: form.datePaiement,
      reference: form.reference.trim() || undefined,
    })
    ElMessage.success(exonere ? 'Demande exonérée' : 'Encaissement enregistré')
    visible.value = false
    emit('paid')
  } catch (e) {
    ElMessage.error((e as Error).message || 'Erreur lors de l’encaissement')
  }
}

defineExpose({ open })
</script>

<style scoped>
.labo-paiement__recap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--cd-surface-alt, #f6f7fb);
  border: 1px solid var(--cd-border, #e3e6ef);
}

.labo-paiement__numero {
  font-weight: 600;
  font-size: 13px;
  color: var(--cd-primary-dark, #1f2a44);
}

.labo-paiement__patient {
  font-size: 13px;
  color: var(--cd-gray-700, #3c4257);
  display: flex;
  align-items: center;
  gap: 6px;
}

.labo-paiement__externe {
  font-size: 10.5px;
}

.labo-paiement__hint {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--cd-muted, #6b7280);
}

.labo-paiement__field {
  width: 100%;
}
</style>
