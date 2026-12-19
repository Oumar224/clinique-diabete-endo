<template>
  <el-dialog
    v-model="visible"
    title="Détail de l'activité"
    width="720px"
    destroy-on-close
    class="audit-detail-dialog"
  >
    <div v-if="loading" class="audit-detail__state" role="status">
      Chargement du détail…
    </div>
    <div v-else-if="error" class="audit-detail__state audit-detail__state--error" role="alert">
      {{ error }}
    </div>
    <template v-else-if="detail">
      <div class="audit-detail__meta">
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Date</span>
          <span class="audit-detail__meta-value">{{ formatTimestamp(detail.timestamp) }}</span>
        </div>
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Utilisateur</span>
          <span class="audit-detail__meta-value">{{ auditUserLabel(detail) }}</span>
        </div>
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Rôle</span>
          <span class="audit-detail__meta-value">{{ auditRoleLabel(detail.userRole) }}</span>
        </div>
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Action</span>
          <span class="audit-detail__meta-value">{{ auditActionLabel(detail) }}</span>
        </div>
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Objet concerné</span>
          <span class="audit-detail__meta-value">{{ auditObjectLabel(detail) }}</span>
        </div>
        <div class="audit-detail__meta-item">
          <span class="audit-detail__meta-label">Statut</span>
          <span class="audit-detail__meta-value">
            <span class="cde-badge" :class="`cde-badge--${auditStatusType(detail.status)}`">
              {{ auditStatusLabel(detail.status) }}
            </span>
          </span>
        </div>
      </div>

      <p v-if="detail.errorMessage" class="audit-detail__error" role="alert">
        {{ detail.errorMessage }}
      </p>

      <h3 class="audit-detail__heading">Modifications</h3>
      <div v-if="(detail.lines || []).length" class="audit-detail__lines-scroll">
        <table class="audit-detail__lines">
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">Avant</th>
              <th scope="col">Après</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, index) in detail.lines" :key="`${line.field}-${index}`">
              <th scope="row">{{ auditFieldLabel(line.field) }}</th>
              <td>
                <span v-if="line.masked" class="cde-badge cde-badge--warning audit-detail__masked">Masqué</span>
                <span v-else>{{ auditLineValue(line.oldValue, false) }}</span>
              </td>
              <td>
                <span v-if="line.masked" class="cde-badge cde-badge--warning audit-detail__masked">Masqué</span>
                <span v-else>{{ auditLineValue(line.newValue, false) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="audit-detail__empty">Aucune modification détaillée pour cette activité.</p>

      <details class="audit-detail__tech">
        <summary class="audit-detail__tech-summary">Détails techniques (assistance)</summary>
        <div class="audit-detail__meta audit-detail__meta--tech">
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Modèle</span>
            <span class="audit-detail__meta-value">{{ detail.model || '—' }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Identifiant</span>
            <span class="audit-detail__meta-value">{{ detail.resId ?? '—' }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Méthode</span>
            <span class="audit-detail__meta-value">{{ detail.method || '—' }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Canal</span>
            <span class="audit-detail__meta-value">{{ detail.channel || '—' }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Durée</span>
            <span class="audit-detail__meta-value">{{ formatDuration(detail.durationMs) }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Appareil</span>
            <span class="audit-detail__meta-value">{{ detail.deviceId || '—' }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Synchronisé</span>
            <span class="audit-detail__meta-value">{{ formatTimestamp(detail.syncedAt) }}</span>
          </div>
          <div class="audit-detail__meta-item">
            <span class="audit-detail__meta-label">Action enregistrée</span>
            <span class="audit-detail__meta-value">{{ detail.actionLabel || '—' }}</span>
          </div>
        </div>
        <pre class="audit-detail__json">{{ formattedMetadata }}</pre>
      </details>
    </template>
    <div v-else class="audit-detail__state">Détail indisponible.</div>

    <template #footer>
      <el-button @click="visible = false">Fermer</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  auditActionLabel,
  auditFieldLabel,
  auditLineValue,
  auditObjectLabel,
  auditRoleLabel,
  auditStatusLabel,
  auditStatusType,
  auditUserLabel,
  formatDuration,
  formatTimestamp,
  type AuditLogDetailDTO,
} from '@/composables/useAuditLog'

const props = defineProps<{
  modelValue: boolean
  detail?: AuditLogDetailDTO | null
  loading?: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const formattedMetadata = computed<string>(() => {
  const raw = props.detail?.metadataJson
  if (!raw) return '—'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
})
</script>

<style scoped>
.audit-detail__state {
  padding: 12px 0;
  color: var(--cde-muted);
  font-size: 12px;
}

.audit-detail__state--error {
  color: var(--cde-danger);
}

.audit-detail__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 16px;
}

.audit-detail__meta-item {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px solid var(--cde-border-soft);
  font-size: 12px;
}

.audit-detail__meta-label {
  color: var(--cde-muted);
  white-space: nowrap;
}

.audit-detail__meta-value {
  text-align: right;
  overflow-wrap: anywhere;
}

.audit-detail__error {
  margin: 8px 0;
  padding: 6px 8px;
  border: 1px solid color-mix(in srgb, var(--cde-danger) 22%, transparent);
  border-radius: 4px;
  background: var(--cde-danger-tint);
  color: var(--cde-danger);
  font-size: 12px;
}

.audit-detail__heading {
  margin: 14px 0 6px;
  font-size: 12px;
  font-weight: 700;
}

.audit-detail__tech {
  margin-top: 14px;
  border-top: 1px solid var(--cde-border-soft);
  padding-top: 10px;
}

.audit-detail__tech-summary {
  cursor: pointer;
  color: var(--cde-muted);
  font-size: 12px;
  font-weight: 600;
  user-select: none;
}

.audit-detail__meta--tech {
  margin-top: 8px;
}

.audit-detail__json {
  max-height: 180px;
  margin: 0;
  padding: 8px 10px;
  overflow: auto;
  border: 1px solid var(--cde-border);
  border-radius: 4px;
  background: var(--cde-surface-tint);
  font-size: 11px;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.audit-detail__lines-scroll {
  max-height: 260px;
  overflow: auto;
  border: 1px solid var(--cde-border);
  border-radius: 4px;
}

.audit-detail__lines {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12px;
}

.audit-detail__lines th,
.audit-detail__lines td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--cde-border-soft);
  text-align: left;
  vertical-align: top;
}

.audit-detail__lines thead th {
  position: sticky;
  top: 0;
  background: var(--cde-header-bg);
  color: var(--cde-header-text);
  font-weight: 600;
}

.audit-detail__lines tbody th {
  color: var(--cde-muted);
  font-weight: 600;
  white-space: nowrap;
}

.audit-detail__masked {
  font-variant: small-caps;
}

.audit-detail__empty {
  color: var(--cde-muted);
  font-size: 12px;
}

@media (max-width: 640px) {
  .audit-detail__meta {
    grid-template-columns: 1fr;
  }
}
</style>
