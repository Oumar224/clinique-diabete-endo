<script setup lang="ts">
import { onMounted, onBeforeUnmount, computed, reactive } from 'vue'

interface UpdateInfo {
  version: string
  releaseNotes?: string
  releaseDate?: string
  downloaded?: boolean
}

interface DownloadProgress {
  percent: number
  bytesPerSecond: number
  total: number
  transferred: number
}

const state = reactive({
  showUpdateAvailable: false,
  isDownloading: false,
  isRestarting: false,
  downloadProgress: 0,
  updateInfo: null as UpdateInfo | null,
  updateType: 'info' as 'success' | 'error' | 'info',
  error: null as string | null,
})

const updateTitle = computed(() => {
  if (state.isDownloading) return 'Téléchargement en cours...'
  if (isUpdateDownloaded.value) return 'Mise à jour prête à être installée'
  return 'Mise à jour disponible'
})

const updateMessage = computed<string>(() => {
  if (state.isDownloading) {
    return `Téléchargement de la version ${state.updateInfo?.version} en cours... ${state.downloadProgress}%`
  } else if (isUpdateDownloaded.value) {
    return `La version ${state.updateInfo?.version} est prête à être installée.`
  } else if (state.updateInfo) {
    return `Une nouvelle version ${state.updateInfo.version} est disponible.`
  }
  return ''
})

const isUpdateDownloaded = computed(() => {
  return state.updateInfo?.downloaded || false
})

const progressColor = computed(() => {
  if (state.updateType === 'error') return '#B42318'
  if (state.updateType === 'success') return '#1E7B4F'
  return '#0E7C7B'
})

const onUpdateAvailable = (info: UpdateInfo) => {
  Object.assign(state, {
    showUpdateAvailable: true,
    isDownloading: true,
    updateInfo: info,
    updateType: 'info' as const,
    error: null,
  })

  if (!import.meta.env.PROD) {
    let progress = 0
    const interval = setInterval(() => {
      progress += 5
      if (progress >= 100) {
        clearInterval(interval)
        setTimeout(() => {
          onUpdateDownloaded({
            version: info.version,
            releaseNotes: info.releaseNotes,
            releaseDate: new Date().toISOString(),
          } as UpdateInfo)
        }, 500)
      } else {
        onDownloadProgress({
          percent: progress,
          bytesPerSecond: 1000000,
          total: 100,
          transferred: progress,
        } as DownloadProgress)
      }
    }, 200)
  }
}

const onDownloadProgress = (progressObj: DownloadProgress) => {
  state.downloadProgress = Math.round(progressObj.percent || 0)
}

const onUpdateDownloaded = (info: UpdateInfo) => {
  state.isDownloading = false
  state.updateInfo = { ...(state.updateInfo || {}), ...info, downloaded: true }
  state.updateType = 'success'
}

const restartApp = async () => {
  if (isUpdateDownloaded.value) {
    state.isRestarting = true
    try {
      await window.electronAPI!.autoUpdater.installUpdate()
    } catch (_error) {
      console.error('Erreur lors de l\'installation de la mise à jour:', _error)
      const errorMessage = _error instanceof Error ? _error.message : 'Erreur inconnue'
      state.updateType = 'error'
      state.error = errorMessage
      state.isRestarting = false
    }
  } else {
    state.isDownloading = true
    try {
      await window.electronAPI!.autoUpdater.downloadUpdate()
    } catch (error) {
      console.error('Erreur lors du téléchargement de la mise à jour:', error)
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue'
      state.updateType = 'error'
      state.error = errorMessage
      state.isDownloading = false
    }
  }
}

const dismissUpdate = () => {
  state.showUpdateAvailable = false
}

let cleanupCallbacks: Array<() => void> = []

onMounted(() => {
  if (!window.electronAPI) return
  const { autoUpdater } = window.electronAPI

  cleanupCallbacks = [
    autoUpdater.onUpdateAvailable(onUpdateAvailable),
    autoUpdater.onUpdateDownloaded(onUpdateDownloaded),
    autoUpdater.onDownloadProgress(onDownloadProgress),
    autoUpdater.onError((error) => {
      console.error('Erreur de mise à jour:', error)
    }),
  ]

  autoUpdater.checkForUpdates()
})

onBeforeUnmount(() => {
  cleanupCallbacks.forEach(cleanup => cleanup())
  cleanupCallbacks = []
})
</script>

<template>
  <div
    v-if="state.showUpdateAvailable"
    class="update-card"
    :class="`update-card--${state.updateType}`"
    role="status"
    aria-live="polite"
  >
    <div class="update-card__accent" aria-hidden="true" />

    <div class="update-card__header">
      <div class="update-card__icon-wrap" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path d="M9 2.5V11.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          <path d="M5.5 8.5L9 12L12.5 8.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M3 14.5H15" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </svg>
      </div>
      <div class="update-card__heading">
        <span class="update-card__eyebrow">Mise à jour de l'application</span>
        <h3 class="update-card__title">
          {{ updateTitle }}
        </h3>
      </div>
      <button
        v-if="!state.isDownloading && !state.isRestarting"
        type="button"
        class="update-card__close"
        aria-label="Fermer"
        title="Plus tard"
        @click="dismissUpdate"
      >
        ×
      </button>
    </div>

    <p class="update-card__message">
      {{ updateMessage }}
    </p>

    <p v-if="state.error" class="update-card__error" role="alert">
      {{ state.error }}
    </p>

    <div v-if="state.isDownloading && !isUpdateDownloaded" class="update-card__progress">
      <el-progress
        :percentage="state.downloadProgress"
        :stroke-width="6"
        :show-text="false"
        :color="progressColor"
      />
      <div class="update-card__progress-meta">
        <span>Téléchargement de la mise à jour</span>
        <strong>{{ state.downloadProgress }}%</strong>
      </div>
    </div>

    <div class="update-card__actions">
      <el-button
        v-if="isUpdateDownloaded"
        type="primary"
        :loading="state.isRestarting"
        @click="restartApp"
      >
        Redémarrer maintenant
      </el-button>
      <el-button
        v-else
        type="primary"
        :loading="state.isDownloading"
        :disabled="state.isDownloading"
        @click="restartApp"
      >
        {{ state.isDownloading ? 'Téléchargement…' : 'Télécharger et installer' }}
      </el-button>
      <el-button
        v-if="!state.isDownloading && !state.isRestarting"
        @click="dismissUpdate"
      >
        Plus tard
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.update-card {
  --up-primary: var(--cd-primary, #0E7C7B);
  --up-primary-dark: var(--cd-primary-dark, #0A5E5D);
  --up-primary-soft: var(--cd-primary-lighter, #EAF6F5);
  --up-success: var(--cd-success, #1E7B4F);
  --up-danger: var(--cd-danger, #B42318);
  --up-ink: var(--cd-gray-900, #1F2933);
  --up-muted: var(--cd-gray-600, #667085);
  --up-border: var(--cd-border, #D6E2E1);
  --up-surface: var(--cd-card-bg, #ffffff);
  position: fixed;
  bottom: 20px;
  right: 20px;
  width: 380px;
  max-width: calc(100vw - 32px);
  z-index: 9999;
  overflow: hidden;
  border: 1px solid var(--up-border);
  border-radius: 12px;
  background: var(--up-surface);
  color: var(--up-ink);
  box-shadow: 0 16px 40px rgba(7, 56, 56, 0.18), 0 2px 8px rgba(7, 56, 56, 0.08);
  font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
}

.update-card__accent {
  height: 4px;
  background: linear-gradient(90deg, var(--up-primary) 0%, #C8A24A 100%);
}

.update-card--success .update-card__accent {
  background: linear-gradient(90deg, var(--up-success) 0%, #C8A24A 100%);
}

.update-card--error .update-card__accent {
  background: var(--up-danger);
}

.update-card__header {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px 0;
}

.update-card__icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 9px;
  background: var(--up-primary-soft);
  color: var(--up-primary-dark);
}

.update-card--success .update-card__icon-wrap {
  background: color-mix(in srgb, var(--up-success) 12%, #ffffff);
  color: var(--up-success);
}

.update-card--error .update-card__icon-wrap {
  background: color-mix(in srgb, var(--up-danger) 12%, #ffffff);
  color: var(--up-danger);
}

.update-card__heading {
  flex: 1;
  min-width: 0;
}

.update-card__eyebrow {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--up-muted);
}

.update-card__title {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--up-primary-dark);
  line-height: 1.35;
}

.update-card--success .update-card__title {
  color: var(--up-success);
}

.update-card--error .update-card__title {
  color: var(--up-danger);
}

.update-card__close {
  border: 0;
  background: transparent;
  color: var(--up-muted);
  font-size: 20px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
  border-radius: 6px;
}

.update-card__close:hover {
  color: var(--up-ink);
  background: var(--cd-widget-bg, #f5f7fa);
}

.update-card__message {
  margin: 8px 16px 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--up-muted);
}

.update-card__error {
  margin: 8px 16px 0;
  padding: 7px 9px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--up-danger) 8%, #ffffff);
  border: 1px solid color-mix(in srgb, var(--up-danger) 22%, transparent);
  color: var(--up-danger);
  font-size: 12px;
}

.update-card__progress {
  margin: 12px 16px 0;
}

.update-card__progress-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
  font-size: 11px;
  color: var(--up-muted);
}

.update-card__progress-meta strong {
  color: var(--up-primary-dark);
}

.update-card__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  padding: 14px 16px 16px;
}

.update-card :deep(.el-button--primary) {
  --el-button-bg-color: var(--up-primary);
  --el-button-border-color: var(--up-primary);
  --el-button-hover-bg-color: var(--up-primary-dark);
  --el-button-hover-border-color: var(--up-primary-dark);
  --el-button-active-bg-color: var(--up-primary-dark);
  --el-button-active-border-color: var(--up-primary-dark);
}

.update-card--success :deep(.el-button--primary) {
  --el-button-bg-color: var(--up-success);
  --el-button-border-color: var(--up-success);
  --el-button-hover-bg-color: color-mix(in srgb, var(--up-success) 85%, #000000);
  --el-button-hover-border-color: color-mix(in srgb, var(--up-success) 85%, #000000);
}

.update-card :deep(.el-progress-bar__outer) {
  background-color: var(--cd-primary-lighter, #EAF6F5);
  border-radius: 999px;
}

.update-card :deep(.el-progress-bar__inner) {
  border-radius: 999px;
}
</style>
