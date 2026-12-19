<template>
  <div class="alert-center">
    <button
      type="button"
      class="alert-center__bell"
      data-test="alert-bell"
      :aria-label="`Alertes internes (${unreadCount} non lue${unreadCount > 1 ? 's' : ''})`"
      :title="unreadCount > 0 ? `${unreadCount} alerte(s) non lue(s)` : 'Alertes internes'"
      @click="open = true"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M4.5 12.5V8C4.5 5.5 6.5 3.5 9 3.5C11.5 3.5 13.5 5.5 13.5 8V12.5L15 14H3L4.5 12.5Z" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" fill="currentColor" fill-opacity="0.08"/>
        <path d="M7.5 15C7.8 15.7 8.3 16 9 16C9.7 16 10.2 15.7 10.5 15" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
      </svg>
      <span
        v-if="unreadCount > 0"
        class="alert-center__badge"
        data-test="unread-badge"
      >{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
    </button>

    <el-drawer
      v-model="open"
      title="Alertes internes"
      size="440px"
      class="alert-center__drawer"
    >
      <div class="alert-center__toolbar">
        <el-button
          size="small"
          :disabled="unreadCount === 0"
          data-test="mark-all-read"
          @click="onMarkAllRead"
        >
          Tout marquer comme lu
        </el-button>
        <el-button
          v-if="canCreate"
          size="small"
          type="primary"
          data-test="new-alert-toggle"
          @click="showForm = !showForm"
        >
          {{ showForm ? 'Annuler' : 'Nouvelle alerte' }}
        </el-button>
      </div>

      <form
        v-if="showForm && canCreate"
        class="alert-center__form"
        @submit.prevent="onCreate"
      >
        <label class="alert-center__label">Titre</label>
        <input v-model="form.title" class="alert-center__input" data-test="alert-title" placeholder="Ex. Réunion d'équipe" maxlength="120">
        <label class="alert-center__label">Message</label>
        <textarea v-model="form.message" class="alert-center__input" data-test="alert-message" rows="3" placeholder="Votre message…" />
        <label class="alert-center__label">Niveau</label>
        <select v-model="form.severity" class="alert-center__input" data-test="alert-severity">
          <option value="info">Information</option>
          <option value="warning">Avertissement</option>
          <option value="critical">Urgent</option>
        </select>
        <label class="alert-center__label">Destinataires (rôles — aucun = tout le monde)</label>
        <div class="alert-center__roles">
          <label v-for="(label, role) in ALERT_ROLE_LABELS" :key="role" class="alert-center__role-check">
            <input v-model="form.targetRoles" type="checkbox" :value="role">
            {{ label }}
          </label>
        </div>
        <el-button
          type="primary"
          size="small"
          :loading="submitting"
          data-test="alert-submit"
          @click="onCreate"
        >
          Publier l'alerte
        </el-button>
      </form>

      <p v-if="error" class="alert-center__error" role="alert">
        {{ error }}
      </p>

      <div v-if="loading && alerts.length === 0" class="alert-center__state" role="status">
        Chargement des alertes…
      </div>
      <div v-else-if="alerts.length === 0" class="alert-center__state">
        Aucune alerte pour le moment.
      </div>
      <ul v-else class="alert-center__list">
        <li
          v-for="alert in alerts"
          :key="alert.id"
          class="alert-center__item"
          :class="{ 'alert-center__item--unread': !alert.read, [`alert-center__item--${alert.severity}`]: true }"
          :data-alert-id="alert.id"
          :data-read="alert.read ? 'true' : 'false'"
        >
          <div class="alert-center__item-head">
            <span class="alert-center__severity" :class="`alert-center__severity--${alert.severity}`">
              {{ alertSeverityLabel(alert.severity) }}
            </span>
            <span class="alert-center__date">{{ formatAlertDate(alert.createdAt) }}</span>
          </div>
          <h4 class="alert-center__item-title">{{ alert.title }}</h4>
          <p class="alert-center__message">{{ alert.message }}</p>
          <div class="alert-center__item-foot">
            <span class="alert-center__meta">
              {{ alert.createdByName || 'Système' }}
              <template v-if="alert.targetRoles.length > 0">
                · {{ alert.targetRoles.map(r => ALERT_ROLE_LABELS[r] || r).join(', ') }}
              </template>
            </span>
            <span class="alert-center__item-actions">
              <button
                v-if="!alert.read"
                type="button"
                class="alert-center__action"
                data-test="mark-read"
                @click="onMarkRead(alert.id)"
              >
                Marquer comme lu
              </button>
              <button
                v-if="isAdmin"
                type="button"
                class="alert-center__action alert-center__action--danger"
                data-test="delete-alert"
                @click="onDelete(alert.id)"
              >
                Supprimer
              </button>
            </span>
          </div>
        </li>
      </ul>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  ALERT_ROLE_LABELS,
  alertSeverityLabel,
  formatAlertDate,
  useInternalAlerts,
  type InternalAlertSeverity,
} from '@/composables/useInternalAlerts'

const {
  alerts,
  loading,
  error,
  unreadCount,
  canCreate,
  isAdmin,
  load,
  markRead,
  markAllRead,
  createAlert,
  deleteAlert,
} = useInternalAlerts()

const open = ref(false)
const showForm = ref(false)
const submitting = ref(false)
const form = reactive<{ title: string; message: string; severity: InternalAlertSeverity; targetRoles: string[] }>({
  title: '',
  message: '',
  severity: 'info',
  targetRoles: [],
})

let timer: ReturnType<typeof setInterval> | null = null

async function onMarkRead(id: string): Promise<void> {
  await markRead(id)
}

async function onMarkAllRead(): Promise<void> {
  await markAllRead()
}

async function onCreate(): Promise<void> {
  if (!form.title.trim() || !form.message.trim()) return
  submitting.value = true
  const ok = await createAlert({
    title: form.title.trim(),
    message: form.message.trim(),
    severity: form.severity,
    targetRoles: [...form.targetRoles],
  })
  submitting.value = false
  if (ok) {
    form.title = ''
    form.message = ''
    form.severity = 'info'
    form.targetRoles = []
    showForm.value = false
  }
}

async function onDelete(id: string): Promise<void> {
  await deleteAlert(id)
}

onMounted(() => {
  void load(true)
  timer = setInterval(() => { void load(true) }, 30000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.alert-center {
  display: flex;
  align-items: center;
}

.alert-center__bell {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--cd-border);
  border-radius: 8px;
  background: var(--cd-card-bg);
  color: var(--cd-gray-700, #344054);
  cursor: pointer;
}

.alert-center__bell:hover {
  background: var(--cd-widget-bg, #f5f7fa);
}

.alert-center__badge {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--el-color-danger, #e74c3c);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
}

.alert-center__toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.alert-center__form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid var(--cd-border);
  border-radius: 6px;
  background: var(--cd-widget-bg, #f8fafc);
}

.alert-center__label {
  font-size: 11px;
  font-weight: 600;
  color: var(--cd-gray-600, #475467);
}

.alert-center__input {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--cd-border);
  border-radius: 4px;
  font-size: 12px;
  box-sizing: border-box;
  background: #fff;
}

.alert-center__roles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 4px;
}

.alert-center__role-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
}

.alert-center__error {
  margin: 0 0 8px;
  padding: 6px 8px;
  border-radius: 4px;
  background: var(--cde-danger-tint, #fdecea);
  color: var(--cde-danger, #c0392b);
  font-size: 12px;
}

.alert-center__state {
  color: var(--cd-gray-500, #667085);
  font-size: 12px;
  padding: 12px 0;
}

.alert-center__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.alert-center__item {
  padding: 10px;
  border: 1px solid var(--cd-border);
  border-left: 3px solid var(--cd-gray-300, #cbd5e1);
  border-radius: 6px;
  background: #fff;
}

.alert-center__item--unread {
  background: color-mix(in srgb, var(--cd-primary, #1a3c6e) 5%, #fff);
}

.alert-center__item--warning {
  border-left-color: var(--el-color-warning, #e6a23c);
}

.alert-center__item--critical {
  border-left-color: var(--el-color-danger, #e74c3c);
}

.alert-center__item--info {
  border-left-color: var(--el-color-primary, #409eff);
}

.alert-center__item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.alert-center__severity {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--cd-gray-600, #475467);
}

.alert-center__severity--critical {
  color: var(--el-color-danger, #c0392b);
}

.alert-center__severity--warning {
  color: var(--el-color-warning-dark, #b26a00);
}

.alert-center__date {
  font-size: 10px;
  color: var(--cd-gray-500, #667085);
}

.alert-center__item-title {
  margin: 4px 0;
  font-size: 13px;
  font-weight: 700;
}

.alert-center__message {
  margin: 0 0 6px;
  font-size: 12px;
  white-space: pre-wrap;
  color: var(--cd-gray-700, #344054);
}

.alert-center__item-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.alert-center__meta {
  font-size: 10px;
  color: var(--cd-gray-500, #667085);
}

.alert-center__item-actions {
  display: inline-flex;
  gap: 8px;
}

.alert-center__action {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--el-color-primary, #1a5fb4);
  font-size: 11px;
  cursor: pointer;
  text-decoration: underline;
}

.alert-center__action--danger {
  color: var(--el-color-danger, #c0392b);
}
</style>
