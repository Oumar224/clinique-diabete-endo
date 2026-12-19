import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { InternalAlertService } from '../services/internal-alert.service'
import { APP_ROLES, type AppRole } from '../utils/authorization'
import type { CreateInternalAlertParams } from '../dto/internal-alert.dto'

const ALL_ROLES: readonly AppRole[] = APP_ROLES
const AUTHOR_ROLES: readonly AppRole[] = ['ADMIN', 'MEDECIN', 'SECRETAIRE']
const ADMIN_ROLES: readonly AppRole[] = ['ADMIN']

export function registerInternalAlertHandlers(): void {
  const service = () => container.resolve(InternalAlertService)

  createHandler('internal-alerts:list', async (_params, actor) => {
    if (!actor) throw new Error('Acteur authentifié requis')
    return service().listForUser(actor.userId, actor.role)
  }, { roles: ALL_ROLES })

  createHandler('internal-alerts:list-all', async () => service().listAll(), { roles: ADMIN_ROLES })

  createHandler('internal-alerts:create', async (params: CreateInternalAlertParams, actor) => {
    if (!actor) throw new Error('Acteur authentifié requis')
    return service().create(params ?? {} as CreateInternalAlertParams, actor)
  }, { roles: AUTHOR_ROLES })

  createHandler('internal-alerts:mark-read', async ({ id }: { id: string }, actor) => {
    if (!actor) throw new Error('Acteur authentifié requis')
    await service().markRead(String(id ?? ''), actor.userId)
    return { success: true }
  }, { roles: ALL_ROLES })

  createHandler('internal-alerts:mark-all-read', async (_params, actor) => {
    if (!actor) throw new Error('Acteur authentifié requis')
    const updated = await service().markAllRead(actor.userId, actor.role)
    return { success: true, updated }
  }, { roles: ALL_ROLES })

  createHandler('internal-alerts:delete', async ({ id }: { id: string }) => {
    await service().deactivate(String(id ?? ''))
    return { success: true }
  }, { roles: ADMIN_ROLES })
}
