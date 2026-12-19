import { ipcMain } from 'electron'
import { container } from 'tsyringe'
import { RemoteSyncService } from '../automerge/remote-sync.service'
import { DEFAULT_SERVER_URL } from '../automerge/sync-config'

interface SyncAuditInput {
  model: string
  method: 'read' | 'write' | 'action'
  channel: string
  actionLabel: string
  status: 'success' | 'error'
  errorMessage?: string
  durationMs: number
}

async function recordSyncAudit(input: SyncAuditInput): Promise<void> {
  try {
    // Import paresseux : évite de charger la chaîne base de données/tsyringe
    // au simple enregistrement des handlers (et dans les tests unitaires).
    const { AuditLogService } = await import('../services/audit-log.service')
    await container.resolve(AuditLogService).record(input)
  } catch (error) {
    console.warn('[CDE][AUDIT] Journal indisponible (sync) :', error instanceof Error ? error.message : String(error))
  }
}

/**
 * Enregistre un canal de synchronisation en l'instrumentant dans le journal
 * d'audit (ces canaux n'utilisent pas `createHandler`).
 */
function handleSyncChannel(
  channel: string,
  method: 'read' | 'write' | 'action',
  handler: (event: Electron.IpcMainInvokeEvent, params?: any) => Promise<unknown> | unknown,
): void {
  ipcMain.handle(channel, async (event, params) => {
    const startedAt = Date.now()
    try {
      const result = await handler(event, params)
      await recordSyncAudit({
        model: 'sync',
        method,
        channel,
        actionLabel: channel.endsWith(':status') ? 'Consultation de l’état de la synchronisation'
          : channel.endsWith(':start') ? 'Démarrage de la synchronisation'
            : channel.endsWith(':stop') ? 'Arrêt de la synchronisation'
              : 'Configuration de la synchronisation',
        status: 'success',
        durationMs: Date.now() - startedAt,
      })
      return result
    } catch (error) {
      await recordSyncAudit({
        model: 'sync',
        method,
        channel,
        actionLabel: channel.endsWith(':status') ? 'Consultation de l’état de la synchronisation'
          : channel.endsWith(':start') ? 'Démarrage de la synchronisation'
            : channel.endsWith(':stop') ? 'Arrêt de la synchronisation'
              : 'Configuration de la synchronisation',
        status: 'error',
        errorMessage: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startedAt,
      })
      throw error
    }
  })
}

export function registerSyncHandlers(): void {
  handleSyncChannel('sync:configure-session', 'write', (_event, { userId, role }: { userId: number | string; role?: string }) => {
    const service = container.resolve(RemoteSyncService)
    service.configureSession(userId, role)
    return true
  })

  handleSyncChannel('sync:status', 'read', async () => {
    const service = container.resolve(RemoteSyncService)
    return service.getStatus()
  })

  handleSyncChannel('sync:start', 'action', async (_event, serverUrl?: string) => {
    const service = container.resolve(RemoteSyncService)
    if (serverUrl && serverUrl !== DEFAULT_SERVER_URL) {
      console.warn(`[Sync] Ignoring renderer-supplied server URL '${serverUrl}'; using default '${DEFAULT_SERVER_URL}'`)
    }
    await service.start()
    return service.getStatus()
  })

  handleSyncChannel('sync:stop', 'action', async () => {
    const service = container.resolve(RemoteSyncService)
    await service.stop()
    return service.getStatus()
  })
}
