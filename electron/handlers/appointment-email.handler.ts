import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { AppointmentEmailService } from '../services/appointment-email.service'
import type { AppRole } from '../utils/authorization'
import type { AppointmentEmailConfigInput } from '../dto/appointment-email.dto'

const ADMIN_ROLES: readonly AppRole[] = ['ADMIN']
const ADMIN_SECRETARY_ROLES: readonly AppRole[] = ['ADMIN', 'SECRETAIRE']

export function registerAppointmentEmailHandlers(): void {
  const service = () => container.resolve(AppointmentEmailService)

  createHandler('appointments:email-config:get', async () => {
    const svc = service()
    return {
      config: await svc.getConfig(),
      lastPollAt: await svc.getLastPollAt(),
    }
  }, { roles: ADMIN_ROLES })

  createHandler('appointments:email-config:save', async (params: AppointmentEmailConfigInput) =>
    service().saveConfig(params ?? {}), { roles: ADMIN_ROLES })

  createHandler('appointments:email-config:test', async (params: AppointmentEmailConfigInput = {}) =>
    service().testConnection(params ?? {}), { roles: ADMIN_ROLES })

  createHandler('appointments:email-poll-now', async () => service().pollOnce(true), {
    roles: ADMIN_SECRETARY_ROLES,
  })

  createHandler('appointments:email-requests', async ({ limit }: { limit?: number } = {}) =>
    service().listRequests(limit ?? 50), { roles: ADMIN_SECRETARY_ROLES })
}
