import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { DocumentDeliveryService } from '../services/document-delivery.service'
import type { AppRole } from '../utils/authorization'
import type { DocumentDeliveryConfigInput, SendDocumentParams } from '../dto/document-delivery.dto'

const ADMIN_ROLES: readonly AppRole[] = ['ADMIN']
const SENDER_ROLES: readonly AppRole[] = ['ADMIN', 'MEDECIN', 'SECRETAIRE']

export function registerDocumentDeliveryHandlers(): void {
  const service = () => container.resolve(DocumentDeliveryService)

  createHandler('document-deliveries:config:get', async () => service().getConfig(), { roles: ADMIN_ROLES })
  createHandler('document-deliveries:config:save', async (params: DocumentDeliveryConfigInput) =>
    service().saveConfig(params ?? {}), { roles: ADMIN_ROLES })

  createHandler('document-deliveries:send', async (params: SendDocumentParams, actor) => {
    const actorInfo = actor ? { userId: actor.userId, nom: actor.nom ?? null } : null
    return service().sendDocument(params ?? ({} as SendDocumentParams), actorInfo)
  }, { roles: SENDER_ROLES })

  createHandler('document-deliveries:list', async (params: { documentId?: string | null; limit?: number } = {}) =>
    service().listDeliveries(params.documentId ?? null, params.limit ?? 50), { roles: SENDER_ROLES })
}
