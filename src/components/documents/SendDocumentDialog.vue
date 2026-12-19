<template>
  <el-dialog
    v-model="visible"
    :title="`Envoyer — ${documentTitle || 'Document'}`"
    width="540px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <form class="sdd" @submit.prevent="onSend">
      <label class="sdd__label">Canal</label>
      <div class="sdd__channels" role="radiogroup" aria-label="Canal d'envoi">
        <label class="sdd__channel">
          <input v-model="form.channel" type="radio" value="email" data-test="channel-email">
          E-mail
        </label>
        <label class="sdd__channel">
          <input v-model="form.channel" type="radio" value="whatsapp" data-test="channel-whatsapp">
          WhatsApp
        </label>
        <label class="sdd__channel sdd__channel--disabled">
          <input v-model="form.channel" type="radio" value="sms" disabled data-test="channel-sms">
          SMS (bientôt)
        </label>
      </div>

      <label class="sdd__label" for="sdd-recipient">
        {{ form.channel === 'email' ? 'Adresse e-mail du destinataire' : 'Numéro WhatsApp du destinataire' }}
      </label>
      <input
        id="sdd-recipient"
        v-model="form.recipient"
        class="sdd__input"
        data-test="recipient"
        :placeholder="form.channel === 'email' ? 'patient@example.com' : '+224 620 00 00 00'"
      >

      <label class="sdd__label">Objet (e-mail)</label>
      <input
        v-model="form.subject"
        class="sdd__input"
        data-test="subject"
        :placeholder="documentTitle || 'Votre document'"
      >

      <label class="sdd__label">Message</label>
      <textarea
        v-model="form.message"
        class="sdd__input"
        data-test="message"
        rows="3"
        placeholder="Message accompagnant le document (facultatif)"
      />

      <p v-if="error" class="sdd__error" role="alert">
        {{ error }}
      </p>

      <div class="sdd__history" v-if="deliveries.length > 0">
        <h4 class="sdd__subtitle">Derniers envois</h4>
        <ul class="sdd__history-list">
          <li v-for="d in deliveries" :key="d.id" class="sdd__history-item">
            <span class="sdd__history-main">{{ channelLabel(d.channel) }} → {{ d.recipient }}</span>
            <span class="cde-badge" :class="d.status === 'sent' ? 'cde-badge--success' : d.status === 'failed' ? 'cde-badge--danger' : 'cde-badge--warning'">
              {{ deliveryStatusLabel(d.status) }}
            </span>
            <span class="sdd__history-date">{{ formatDateTime(d.createdAt) }}</span>
            <span v-if="d.errorMessage" class="sdd__history-error">{{ d.errorMessage }}</span>
          </li>
        </ul>
      </div>

      <div class="sdd__footer">
        <el-button @click="visible = false">Annuler</el-button>
        <el-button type="primary" :loading="sending" data-test="send-submit" @click="onSend">
          Envoyer
        </el-button>
      </div>
    </form>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'

interface Delivery {
  id: string
  channel: string
  recipient: string
  status: string
  errorMessage: string | null
  createdAt: string
}

const props = defineProps<{
  modelValue: boolean
  documentId: string | null
  documentTitle?: string | null
  defaultRecipient?: string | null
  defaultSubject?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  sent: []
}>()

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const sending = ref(false)
const error = ref<string | null>(null)
const deliveries = ref<Delivery[]>([])
const form = reactive({
  channel: 'email' as 'email' | 'whatsapp' | 'sms',
  recipient: '',
  subject: '',
  message: '',
})

async function loadDeliveries(): Promise<void> {
  if (!props.documentId) return
  try {
    const res = await ipcInvoke<Delivery[]>('document-deliveries:list', { documentId: props.documentId, limit: 5 }, { silent: true })
    deliveries.value = Array.isArray(res) ? res : []
  } catch {
    deliveries.value = []
  }
}

watch(visible, (open) => {
  if (!open) return
  error.value = null
  form.channel = 'email'
  form.recipient = props.defaultRecipient || ''
  form.subject = props.defaultSubject || props.documentTitle || ''
  form.message = ''
  void loadDeliveries()
}, { immediate: true })

async function onSend(): Promise<void> {
  if (!props.documentId || sending.value) return
  if (form.channel === 'sms') {
    error.value = 'Le canal SMS sera disponible dans une version ultérieure.'
    return
  }
  error.value = null
  sending.value = true
  try {
    await ipcInvoke('document-deliveries:send', {
      documentId: props.documentId,
      channel: form.channel,
      recipient: form.recipient || undefined,
      subject: form.subject || undefined,
      message: form.message || undefined,
    })
    ElMessage.success('Document envoyé')
    emit('sent')
    await loadDeliveries()
    visible.value = false
  } catch (e) {
    error.value = (e as Error).message || "Erreur lors de l'envoi du document"
    ElMessage.error(error.value)
  } finally {
    sending.value = false
  }
}

function channelLabel(channel: string): string {
  if (channel === 'email') return 'E-mail'
  if (channel === 'whatsapp') return 'WhatsApp'
  return 'SMS'
}

function deliveryStatusLabel(status: string): string {
  if (status === 'sent') return 'Envoyé'
  if (status === 'failed') return 'Échec'
  return 'En cours'
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}
</script>

<style scoped>
.sdd {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sdd__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--cd-gray-600, #475467);
  margin-top: 4px;
}

.sdd__channels {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}

.sdd__channel {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  cursor: pointer;
}

.sdd__channel--disabled {
  color: var(--cde-muted);
  cursor: not-allowed;
}

.sdd__input {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--cde-border, #d0d7e1);
  border-radius: 4px;
  font-size: 12px;
  box-sizing: border-box;
  font-family: inherit;
}

.sdd__error {
  margin: 4px 0 0;
  padding: 6px 8px;
  border-radius: 4px;
  background: var(--cde-danger-tint, #fdecea);
  color: var(--cde-danger, #c0392b);
  font-size: 12px;
}

.sdd__history {
  margin-top: 10px;
  border-top: 1px solid var(--cde-border-soft, #e5e9f0);
  padding-top: 8px;
}

.sdd__subtitle {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 700;
}

.sdd__history-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 120px;
  overflow: auto;
}

.sdd__history-item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11px;
}

.sdd__history-main {
  font-weight: 600;
}

.sdd__history-date {
  color: var(--cde-muted);
}

.sdd__history-error {
  width: 100%;
  color: var(--cde-danger, #c0392b);
}

.sdd__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
</style>
