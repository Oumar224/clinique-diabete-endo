<template>
  <section class="dds">
    <header>
      <h2 class="dds__title">Diffusion des documents</h2>
      <p class="dds__hint">
        Envoi des documents cliniques (ordonnances, comptes rendus, résultats) par e-mail (SMTP existant) et
        WhatsApp Business (Meta WhatsApp Cloud API). Le canal SMS sera ajouté ultérieurement.
      </p>
    </header>

    <el-form v-loading="loading" label-position="top" size="small" class="dds__form">
      <h3 class="dds__subtitle">WhatsApp Business — Meta Cloud API</h3>
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="Activer WhatsApp">
            <el-switch v-model="form.whatsappEnabled" />
          </el-form-item>
        </el-col>
        <el-col :span="9">
          <el-form-item label="Phone Number ID">
            <el-input v-model="form.whatsappPhoneNumberId" placeholder="Ex. 123456789012345" />
          </el-form-item>
        </el-col>
        <el-col :span="9">
          <el-form-item label="Jeton d'accès permanent (Meta)">
            <el-input
              v-model="form.whatsappAccessToken"
              type="password"
              show-password
              autocomplete="new-password"
              :placeholder="hasToken ? 'Jeton enregistré — laisser vide pour conserver' : 'Coller le jeton Meta Cloud API'"
            />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="Template (facultatif)">
            <el-input v-model="form.whatsappTemplateName" placeholder="Ex. document_notification" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Langue template">
            <el-input v-model="form.whatsappTemplateLanguage" placeholder="fr" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Version API Graph">
            <el-input v-model="form.whatsappApiVersion" placeholder="v20.0" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="Indicatif pays (par défaut)">
            <el-input v-model="form.whatsappDefaultCountryCode" placeholder="Ex. 224" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="SMS">
            <el-checkbox v-model="form.smsEnabled" disabled>
              SMS (bientôt disponible)
            </el-checkbox>
          </el-form-item>
        </el-col>
      </el-row>
      <p class="dds__note">
        Sans template, un message « document » est envoyé directement (valable dans la fenêtre de conversation client).
        Avec template, un modèle avec en-tête document et paramètre de message est utilisé.
      </p>
      <div class="dds__actions">
        <el-button type="primary" :loading="saving" data-test="save-delivery-config" @click="onSave">
          Enregistrer
        </el-button>
      </div>
    </el-form>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'

interface DeliveryConfig {
  whatsappEnabled: boolean
  whatsappPhoneNumberId: string
  whatsappAccessToken: string
  hasWhatsappToken: boolean
  whatsappTemplateName: string
  whatsappTemplateLanguage: string
  whatsappApiVersion: string
  whatsappDefaultCountryCode: string
  smsEnabled: boolean
}

const loading = ref(false)
const saving = ref(false)
const hasToken = ref(false)
const form = reactive({
  whatsappEnabled: false,
  whatsappPhoneNumberId: '',
  whatsappAccessToken: '',
  whatsappTemplateName: '',
  whatsappTemplateLanguage: 'fr',
  whatsappApiVersion: 'v20.0',
  whatsappDefaultCountryCode: '',
  smsEnabled: false,
})

function apply(config: DeliveryConfig): void {
  form.whatsappEnabled = Boolean(config.whatsappEnabled)
  form.whatsappPhoneNumberId = config.whatsappPhoneNumberId || ''
  form.whatsappAccessToken = ''
  hasToken.value = Boolean(config.hasWhatsappToken)
  form.whatsappTemplateName = config.whatsappTemplateName || ''
  form.whatsappTemplateLanguage = config.whatsappTemplateLanguage || 'fr'
  form.whatsappApiVersion = config.whatsappApiVersion || 'v20.0'
  form.whatsappDefaultCountryCode = config.whatsappDefaultCountryCode || ''
  form.smsEnabled = Boolean(config.smsEnabled)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    const config = await ipcInvoke<DeliveryConfig>('document-deliveries:config:get')
    if (config) apply(config)
  } catch (e) {
    ElMessage.error((e as Error).message || 'Impossible de charger la configuration de diffusion')
  } finally {
    loading.value = false
  }
}

async function onSave(): Promise<void> {
  saving.value = true
  try {
    const saved = await ipcInvoke<DeliveryConfig>('document-deliveries:config:save', {
      whatsappEnabled: form.whatsappEnabled,
      whatsappPhoneNumberId: form.whatsappPhoneNumberId,
      whatsappAccessToken: form.whatsappAccessToken || undefined,
      whatsappTemplateName: form.whatsappTemplateName,
      whatsappTemplateLanguage: form.whatsappTemplateLanguage,
      whatsappApiVersion: form.whatsappApiVersion,
      whatsappDefaultCountryCode: form.whatsappDefaultCountryCode,
      smsEnabled: form.smsEnabled,
    })
    if (saved) apply(saved)
    ElMessage.success('Configuration de diffusion enregistrée')
  } catch (e) {
    ElMessage.error((e as Error).message || "Erreur lors de l'enregistrement")
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.dds {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dds__title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--cde-heading, #1a3c6e);
}

.dds__subtitle {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
}

.dds__hint,
.dds__note {
  margin: 0;
  color: var(--cde-muted);
  font-size: 12px;
  line-height: 1.5;
}

.dds__note {
  margin-bottom: 10px;
}

.dds__form {
  padding: 12px 14px;
  border: 1px solid var(--cde-border-soft);
  border-radius: 6px;
  background: var(--cde-surface);
}
</style>
