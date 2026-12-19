import { container } from 'tsyringe'
import { InternalAlertService } from '../services/internal-alert.service'
import type { CreateInternalAlertParams } from '../dto/internal-alert.dto'

/**
 * Émet une alerte interne système (déclenchée par un événement métier).
 * Best-effort : une panne de notification ne doit jamais bloquer l'opération.
 */
export async function notifyInternalAlert(params: CreateInternalAlertParams): Promise<void> {
  try {
    await container.resolve(InternalAlertService).create(
      { ...params, severity: params.severity ?? 'info' },
      null,
    )
  } catch (error) {
    console.warn(
      '[CDE][ALERT] Notification interne non enregistrée :',
      error instanceof Error ? error.message : String(error),
    )
  }
}
