<template>
  <section class="aes">
    <header class="aes__intro">
      <div>
        <h2 class="aes__title">
          Rendez-vous reçus par e-mail (site WordPress)
        </h2>
        <p class="aes__hint">
          L'application relève une boîte IMAP (celle de la clinique) et crée automatiquement les demandes de rendez-vous
          (statut « à confirmer ») dans le planning. Deux cas : soit le formulaire envoie une copie à la clinique
          (messages reçus), soit le site envoie l'e-mail au patient depuis la boîte de la clinique (messages envoyés —
          choisissez alors le dossier « Éléments envoyés / Sent » et filtrez par objet).
        </p>
      </div>
    </header>

    <el-form
      v-loading="loading"
      :model="form"
      label-position="top"
      size="small"
      class="aes__form"
    >
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="Relevé automatique">
            <el-switch v-model="form.enabled" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="Serveur IMAP (hôte)">
            <el-input v-model="form.host" placeholder="imap.gmail.com" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Port">
            <el-input-number v-model="form.port" :min="1" :max="65535" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Sécurité">
            <el-select v-model="form.secure" style="width: 100%">
              <el-option label="SSL / TLS" :value="true" />
              <el-option label="Aucune" :value="false" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="Source des messages">
            <el-select v-model="form.sourceMode" style="width: 100%" data-test="source-mode">
              <el-option label="Messages reçus (copie à la clinique)" value="inbox" />
              <el-option label="Messages envoyés (le site écrit au patient)" value="sent" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="Filtre par objet (mots-clés séparés par des virgules)">
            <el-input
              v-model="form.subjectFilter"
              :placeholder="form.sourceMode === 'sent' ? 'Obligatoire : ex. rendez-vous, rdv, contact' : 'Facultatif : ex. rendez-vous'"
              data-test="subject-filter"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="Dossier IMAP">
            <el-input
              v-model="form.folder"
              :placeholder="form.sourceMode === 'sent' ? 'Éléments envoyés / Sent / INBOX.Sent' : 'INBOX'"
            />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="Utilisateur (adresse e-mail)">
            <el-input v-model="form.user" placeholder="contact@clinique.com" autocomplete="off" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Mot de passe / mot de passe d'application">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              autocomplete="new-password"
              :placeholder="hasPassword ? 'Mot de passe enregistré — laisser vide pour conserver' : 'Mot de passe IMAP'"
            />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Relevé toutes les (min)">
            <el-input-number v-model="form.pollIntervalMinutes" :min="1" :max="1440" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Filtre expéditeur (facultatif)">
            <el-input
              v-model="form.senderFilter"
              placeholder="contact@clinique.com, mon-site.wordpress.com — vide = tous les expéditeurs"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Options">
            <el-checkbox v-model="form.markRead">
              Marquer les messages traités comme lus dans la boîte
            </el-checkbox>
          </el-form-item>
        </el-col>
      </el-row>

      <p v-if="form.sourceMode === 'sent'" class="aes__note aes__note--warn">
        Mode « messages envoyés » : renseignez le dossier « Éléments envoyés / Sent » de la boîte clinique et au moins
        un mot-clé d'objet. Seuls les messages dont l'objet contient un de ces mots-clés créeront un rendez-vous.
      </p>
      <div class="aes__actions">
        <el-button type="primary" :loading="saving" data-test="save" @click="onSave">
          Enregistrer
        </el-button>
        <el-button :loading="testing" data-test="test" @click="onTest">
          Tester la connexion
        </el-button>
        <el-button :loading="polling" data-test="poll" @click="onPollNow">
          Relever maintenant
        </el-button>
        <span v-if="lastPollAt" class="aes__meta">
          Dernier relevé : {{ formatDateTime(lastPollAt) }}
        </span>
      </div>
    </el-form>

    <div v-if="pollResult" class="aes__result" role="status">
      <span v-if="pollResult.skipped">{{ pollResult.message }}</span>
      <span v-else>
        {{ pollResult.fetched }} message(s) analysé(s) :
        {{ pollResult.created }} rendez-vous créé(s),
        {{ pollResult.pendingConfirmation }} à confirmer,
        {{ pollResult.pendingPatient }} patient à rapprocher,
        {{ pollResult.ignored }} ignoré(s),
        {{ pollResult.errors }} erreur(s).
      </span>
    </div>

    <section class="aes__requests">
      <div class="aes__requests-head">
        <h3 class="aes__title aes__title--small">
          Dernières demandes reçues
        </h3>
        <el-button size="small" :loading="loadingRequests" @click="loadRequests">
          Actualiser
        </el-button>
      </div>
      <div class="cde-table-card">
        <el-table :data="requests" size="small" style="width: 100%" v-loading="loadingRequests">
          <el-table-column label="Reçu le" width="130">
            <template #default="{ row }">
              {{ formatDateTime(row.receivedAt || row.createdAt) }}
            </template>
          </el-table-column>
          <el-table-column label="Expéditeur" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.sender || '—' }}
            </template>
          </el-table-column>
          <el-table-column label="Demandeur" min-width="160">
            <template #default="{ row }">
              <div class="aes__requester">
                <span>{{ row.extractedName || '—' }}</span>
                <span v-if="row.extractedPhone" class="aes__sub">{{ row.extractedPhone }}</span>
                <span v-if="row.extractedEmail" class="aes__sub">{{ row.extractedEmail }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="Rendez-vous demandé" min-width="150">
            <template #default="{ row }">
              <div class="aes__requester">
                <span>{{ row.extractedDate || 'Date à préciser' }} {{ row.extractedTime || '' }}</span>
                <span v-if="row.extractedMotif" class="aes__sub">{{ row.extractedMotif }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="Résultat" width="170">
            <template #default="{ row }">
              <span class="cde-badge" :class="`cde-badge--${statusType(row.status)}`">
                {{ statusLabel(row.status) }}
              </span>
              <div v-if="row.errorMessage" class="aes__error">
                {{ row.errorMessage }}
              </div>
              <div v-if="row.appointmentId" class="aes__sub">
                RDV #{{ row.appointmentId }}
              </div>
            </template>
          </el-table-column>
          <template #empty>
            <div class="cde-empty">
              Aucune demande reçue pour l'instant.
            </div>
          </template>
        </el-table>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'

interface EmailConfig {
  enabled: boolean
  host: string
  port: number
  secure: boolean
  user: string
  password: string
  hasPassword: boolean
  folder: string
  pollIntervalMinutes: number
  senderFilter: string
  sourceMode: 'inbox' | 'sent'
  subjectFilter: string
  markRead: boolean
}

interface EmailRequest {
  id: number
  messageId: string
  sender: string | null
  subject: string | null
  receivedAt: string | null
  extractedName: string | null
  extractedPhone: string | null
  extractedEmail: string | null
  extractedDate: string | null
  extractedTime: string | null
  extractedMotif: string | null
  appointmentId: number | null
  status: string
  errorMessage: string | null
  createdAt: string
}

interface PollResult {
  fetched: number
  processed: number
  created: number
  pendingConfirmation: number
  pendingPatient: number
  ignored: number
  errors: number
  skipped?: boolean
  message?: string
}

const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const polling = ref(false)
const loadingRequests = ref(false)
const requests = ref<EmailRequest[]>([])
const lastPollAt = ref<string | null>(null)
const pollResult = ref<PollResult | null>(null)
const hasPassword = ref(false)

const form = reactive({
  enabled: false,
  host: '',
  port: 993,
  secure: true,
  user: '',
  password: '',
  folder: 'INBOX',
  pollIntervalMinutes: 5,
  senderFilter: '',
  sourceMode: 'inbox' as 'inbox' | 'sent',
  subjectFilter: '',
  markRead: false,
})

function applyConfig(config: EmailConfig): void {
  form.enabled = Boolean(config.enabled)
  form.host = config.host || ''
  form.port = config.port || 993
  form.secure = config.secure !== false
  form.user = config.user || ''
  form.password = ''
  hasPassword.value = Boolean(config.hasPassword)
  form.folder = config.folder || 'INBOX'
  form.pollIntervalMinutes = config.pollIntervalMinutes || 5
  form.senderFilter = config.senderFilter || ''
  form.sourceMode = config.sourceMode === 'sent' ? 'sent' : 'inbox'
  form.subjectFilter = config.subjectFilter || ''
  form.markRead = Boolean(config.markRead)
}

async function loadConfig(): Promise<void> {
  loading.value = true
  try {
    const res = await ipcInvoke<{ config: EmailConfig; lastPollAt: string | null }>('appointments:email-config:get')
    if (res?.config) applyConfig(res.config)
    lastPollAt.value = res?.lastPollAt ?? null
  } catch (e) {
    ElMessage.error((e as Error).message || 'Impossible de charger la configuration IMAP')
  } finally {
    loading.value = false
  }
}

async function loadRequests(): Promise<void> {
  loadingRequests.value = true
  try {
    const res = await ipcInvoke<EmailRequest[]>('appointments:email-requests', { limit: 20 })
    requests.value = Array.isArray(res) ? res : []
  } catch (e) {
    ElMessage.error((e as Error).message || 'Impossible de charger les demandes reçues')
  } finally {
    loadingRequests.value = false
  }
}

function payload() {
  return {
    enabled: form.enabled,
    host: form.host,
    port: form.port,
    secure: form.secure,
    user: form.user,
    password: form.password || undefined,
    folder: form.folder,
    pollIntervalMinutes: form.pollIntervalMinutes,
    senderFilter: form.senderFilter,
    sourceMode: form.sourceMode,
    subjectFilter: form.subjectFilter,
    markRead: form.markRead,
  }
}

async function onSave(): Promise<void> {
  saving.value = true
  try {
    const saved = await ipcInvoke<EmailConfig>('appointments:email-config:save', payload())
    if (saved) applyConfig(saved)
    ElMessage.success('Configuration IMAP enregistrée')
  } catch (e) {
    ElMessage.error((e as Error).message || "Erreur lors de l'enregistrement")
  } finally {
    saving.value = false
  }
}

async function onTest(): Promise<void> {
  testing.value = true
  try {
    const res = await ipcInvoke<{ success: boolean; message: string }>('appointments:email-config:test', payload())
    ElMessage.success(res?.message || 'Connexion IMAP réussie')
  } catch (e) {
    ElMessage.error((e as Error).message || 'Connexion IMAP impossible')
  } finally {
    testing.value = false
  }
}

async function onPollNow(): Promise<void> {
  polling.value = true
  try {
    const res = await ipcInvoke<PollResult>('appointments:email-poll-now')
    pollResult.value = res ?? null
    if (!res?.skipped && res?.fetched) {
      ElMessage.success('Relevé effectué')
    } else if (!res?.skipped) {
      ElMessage.info('Aucun nouveau message à traiter')
    }
    await Promise.all([loadRequests(), loadConfig()])
  } catch (e) {
    ElMessage.error((e as Error).message || 'Erreur lors du relevé de la boîte')
  } finally {
    polling.value = false
  }
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}

function statusLabel(status: string): string {
  switch (status) {
    case 'created': return 'Rendez-vous créé'
    case 'pending_confirmation': return 'À confirmer'
    case 'pending_patient': return 'Patient à rapprocher'
    case 'ignored': return 'Ignoré'
    case 'error': return 'Erreur'
    default: return status || '—'
  }
}

function statusType(status: string): 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'created': return 'success'
    case 'pending_confirmation': return 'warning'
    case 'pending_patient': return 'warning'
    case 'error': return 'danger'
    default: return 'info'
  }
}

onMounted(async () => {
  await Promise.all([loadConfig(), loadRequests()])
})
</script>

<style scoped>
.aes {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.aes__title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--cde-heading, #1a3c6e);
}

.aes__title--small {
  font-size: 13px;
}

.aes__hint {
  margin: 0;
  max-width: 860px;
  color: var(--cde-muted);
  font-size: 12px;
  line-height: 1.5;
}

.aes__form {
  padding: 12px 14px;
  border: 1px solid var(--cde-border-soft);
  border-radius: 6px;
  background: var(--cde-surface);
}

.aes__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.aes__meta {
  color: var(--cde-muted);
  font-size: 12px;
}

.aes__note--warn {
  margin: 0 0 10px;
  padding: 7px 9px;
  border-radius: 4px;
  background: #FBF5E6;
  border: 1px solid #E8D6A8;
  color: #7A5A12;
}

.aes__result {
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--cde-primary, #1a3c6e) 22%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, var(--cde-primary, #1a3c6e) 6%, transparent);
  font-size: 12px;
}

.aes__requests {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aes__requests-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aes__requester {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.aes__sub {
  color: var(--cde-muted);
  font-size: 11px;
}

.aes__error {
  margin-top: 3px;
  color: var(--cde-danger);
  font-size: 11px;
  white-space: normal;
}
</style>
