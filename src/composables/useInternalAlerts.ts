import { computed, ref } from 'vue'
import { ipcInvoke } from '@/utils/ipc'
import { useAuth } from '@/composables/useAuth'

export type InternalAlertSeverity = 'info' | 'warning' | 'critical'

export interface InternalAlertDTO {
  id: string
  title: string
  message: string
  severity: InternalAlertSeverity
  targetRoles: string[]
  targetUserIds: number[]
  createdBy: number | null
  createdByName: string | null
  createdAt: string
  expiresAt: string | null
  isActive: boolean
  read: boolean
  readAt: string | null
}

export interface CreateInternalAlertPayload {
  title: string
  message: string
  severity?: InternalAlertSeverity
  targetRoles?: string[]
  expiresAt?: string | null
}

const alerts = ref<InternalAlertDTO[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
let loaded = false

export const ALERT_ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrateur',
  MEDECIN: 'Médecin',
  SECRETAIRE: 'Secrétaire',
  PHARMACIEN: 'Pharmacien',
  COMPTABLE: 'Comptable',
  INFIRMIER: 'Infirmier',
}

export function alertSeverityLabel(severity: string): string {
  switch (severity) {
    case 'warning': return 'Avertissement'
    case 'critical': return 'Urgent'
    default: return 'Information'
  }
}

export function formatAlertDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}

export function useInternalAlerts() {
  const { user } = useAuth()

  const unreadCount = computed(() => alerts.value.filter(a => !a.read).length)
  const canCreate = computed(() =>
    ['ADMIN', 'MEDECIN', 'SECRETAIRE'].includes(String(user.value?.role ?? '').toUpperCase()),
  )
  const isAdmin = computed(() => String(user.value?.role ?? '').toUpperCase() === 'ADMIN')

  async function load(force = false): Promise<void> {
    if (loaded && !force && loading.value) return
    loading.value = true
    error.value = null
    try {
      const result = await ipcInvoke<InternalAlertDTO[]>('internal-alerts:list', undefined, { silent: true })
      alerts.value = Array.isArray(result) ? result : []
      loaded = true
    } catch (e) {
      error.value = (e as Error).message || 'Impossible de charger les alertes'
    } finally {
      loading.value = false
    }
  }

  async function markRead(id: string): Promise<void> {
    try {
      await ipcInvoke('internal-alerts:mark-read', { id }, { silent: true })
      alerts.value = alerts.value.map(a =>
        a.id === id ? { ...a, read: true, readAt: new Date().toISOString() } : a,
      )
    } catch (e) {
      error.value = (e as Error).message || 'Impossible de marquer l’alerte comme lue'
    }
  }

  async function markAllRead(): Promise<void> {
    try {
      await ipcInvoke('internal-alerts:mark-all-read', undefined, { silent: true })
      const now = new Date().toISOString()
      alerts.value = alerts.value.map(a => (a.read ? a : { ...a, read: true, readAt: now }))
    } catch (e) {
      error.value = (e as Error).message || 'Impossible de tout marquer comme lu'
    }
  }

  async function createAlert(payload: CreateInternalAlertPayload): Promise<boolean> {
    try {
      await ipcInvoke('internal-alerts:create', payload)
      await load(true)
      return true
    } catch (e) {
      error.value = (e as Error).message || 'Impossible de créer l’alerte'
      return false
    }
  }

  async function deleteAlert(id: string): Promise<void> {
    await ipcInvoke('internal-alerts:delete', { id })
    await load(true)
  }

  return {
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
  }
}
