<template>
  <el-dialog
    v-model="visible"
    title="Journal d'activité — conservation et nettoyage"
    width="520px"
    class="audit-purge-dialog"
  >
    <section class="audit-purge__section">
      <h3 class="audit-purge__heading">Durée de conservation</h3>
      <p class="audit-purge__hint">
        Les activités plus anciennes que cette durée sont supprimées automatiquement chaque jour.
      </p>
      <div class="audit-purge__row">
        <span>Conserver pendant</span>
        <el-input-number
          v-model="days"
          :min="1"
          :max="3650"
          :step="1"
          controls-position="right"
          aria-label="Durée de rétention en jours"
        />
        <span>jours</span>
        <el-button
          type="primary"
          size="small"
          :loading="saving"
          :disabled="!isValidDays"
          @click="onSaveRetention"
        >
          Enregistrer
        </el-button>
      </div>
    </section>

    <section class="audit-purge__section">
      <h3 class="audit-purge__heading">Supprimer des entrées</h3>
      <p class="audit-purge__hint">
        Suppression définitive des activités. Limiter à une date (facultatif) :
      </p>
      <div class="audit-purge__row">
        <el-date-picker
          v-model="before"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="Toutes les entrées"
          :clearable="true"
          aria-label="Purger les entrées antérieures à cette date"
        />
        <el-button
          v-if="!confirming"
          type="danger"
          size="small"
          @click="confirming = true"
        >
          Supprimer…
        </el-button>
      </div>

      <div
        v-if="confirming"
        class="audit-purge__confirm"
        role="alertdialog"
        aria-label="Confirmer la suppression"
      >
        <p>
          Cette action est irréversible.
          <template v-if="before">Les activités antérieures au {{ before }} seront supprimées.</template>
          <template v-else>Toutes les activités du journal seront supprimées.</template>
        </p>
        <div class="audit-purge__confirm-actions">
          <el-button type="danger" size="small" :loading="purging" @click="onConfirmPurge">
            Confirmer la suppression
          </el-button>
          <el-button size="small" :disabled="purging" @click="confirming = false">
            Annuler
          </el-button>
        </div>
      </div>
    </section>

    <template #footer>
      <el-button @click="visible = false">Fermer</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: boolean
  retentionDays?: number
  saving?: boolean
  purging?: boolean
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
  (event: 'save-retention', days: number): void
  (event: 'purge', payload: { before?: string }): void
}>()

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const days = ref<number>(props.retentionDays ?? 7)
const before = ref<string | null>(null)
const confirming = ref(false)

watch(() => props.retentionDays, (value) => {
  if (typeof value === 'number') days.value = value
})

watch(visible, (open) => {
  if (!open) confirming.value = false
})

const isValidDays = computed(() => Number.isInteger(days.value) && days.value >= 1 && days.value <= 3650)

function onSaveRetention(): void {
  if (isValidDays.value) emit('save-retention', days.value)
}

function onConfirmPurge(): void {
  emit('purge', before.value ? { before: before.value } : {})
}
</script>

<style scoped>
.audit-purge__section {
  padding: 4px 0 12px;
}

.audit-purge__section + .audit-purge__section {
  border-top: 1px solid var(--cde-border-soft);
  padding-top: 12px;
}

.audit-purge__heading {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 700;
}

.audit-purge__hint {
  margin: 0 0 8px;
  color: var(--cde-muted);
  font-size: 12px;
}

.audit-purge__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
}

.audit-purge__confirm {
  margin-top: 10px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--cde-danger) 28%, transparent);
  border-radius: 4px;
  background: var(--cde-danger-tint);
  color: var(--cde-danger);
  font-size: 12px;
}

.audit-purge__confirm p {
  margin: 0 0 8px;
}

.audit-purge__confirm-actions {
  display: flex;
  gap: 8px;
}
</style>
