import { ipcMain } from 'electron'
import { container } from 'tsyringe'
import { ServiceControllerUtils } from './service-controller-utils'
import { AuthorizationService, authorize } from '../services/auth/authorization.service'
import { AuditLogService, type AuditRecordInput } from '../services/audit-log.service'
import { diffAuditValues } from './audit-diff'
import {
  extractAuditResId,
  extractAuditResIdFromParams,
  loadAuditSnapshot,
} from './audit-snapshots'
import { normalizeAuditModelName } from './audit-masking'
import { auditActionLabel } from './audit-labels'
import {
  AuthorizationError,
  type AppRole,
  type AuthenticatedActor,
} from './authorization'
import type { AuditActorSnapshot, AuditLogMethod } from '../dto/audit-log.dto'

/**
 * Handler IPC.
 *
 * @param params paramètres de l'appel (source : renderer)
 * @param actor  acteur authentifié, fourni par le processus principal.
 *               `undefined` pour les canaux sans contrôle de rôle.
 */
export type IpcHandler<T = unknown> = (params: T, actor?: AuthenticatedActor) => Promise<unknown>

export interface AuditHandlerOptions {
  /** Modèle métier surchargé (défaut : préfixe du canal avant `:`). */
  model?: string
  /** Méthode audit surchargée (défaut : classification depuis le suffixe du canal). */
  method?: AuditLogMethod
  /** Libellé lisible de l'action (défaut : suffixe du canal). */
  label?: string
  /** Métadonnées additionnelles (jamais les valeurs sensibles). */
  metadata?: (params: any, result: any) => unknown
  /** Désactive complètement l'audit pour ce canal. */
  skip?: boolean
}

export interface HandlerOptions {
  /**
   * Liste blanche de rôles autorisés à appeler le canal.
   * Absent ou vide ⇒ aucun contrôle de rôle (compatibilité ascendante).
   */
  roles?: readonly AppRole[]
  /** Surcharges du journal d'audit (optionnel). */
  audit?: AuditHandlerOptions
}

interface ChannelClassification {
  model: string
  action: string
  method: AuditLogMethod
}

const READ_EXACT = new Set([
  'list',
  'get',
  'find',
  'search',
  'preview',
  'list-types',
  'status',
  'check',
  'lookup',
  'validate',
  'get-retention',
  'get-relations',
])

const READ_PREFIXES = ['list-', 'get-', 'find-', 'search-', 'preview-']
const WRITE_PREFIXES = [
  'update',
  'set-',
  'save',
  'patch',
  'toggle-',
  'assign',
  'upsert',
  'sync',
  'rename',
  'reset-',
]
const UNLINK_PREFIXES = ['delete', 'remove', 'unlink']

/** Classifie un canal IPC en modèle / action / méthode audit. */
export function classifyAuditChannel(ipcChannel: string): ChannelClassification {
  const separator = ipcChannel.indexOf(':')
  const model = separator >= 0 ? ipcChannel.slice(0, separator) : ipcChannel
  const action = separator >= 0 ? ipcChannel.slice(separator + 1) : ''
  const lower = action.toLowerCase()

  // Journal d'audit : export/purge/réglage sont des actions ; les lectures sont ignorées par l'audit.
  if (model === 'audit-logs') {
    if (['export', 'purge', 'set-retention'].includes(lower)) {
      return { model, action, method: 'action' }
    }
    return { model, action, method: 'read' }
  }

  if (lower === 'login') return { model, action, method: 'login' }
  if (lower === 'logout') return { model, action, method: 'logout' }

  if (lower === 'create' || lower.startsWith('create-') || lower.startsWith('add-')) {
    return { model, action, method: 'create' }
  }
  if (UNLINK_PREFIXES.some(prefix => lower === prefix || lower.startsWith(prefix))) {
    return { model, action, method: 'unlink' }
  }
  if (WRITE_PREFIXES.some(prefix => lower === prefix || lower.startsWith(prefix))) {
    return { model, action, method: 'write' }
  }
  if (READ_EXACT.has(lower) || READ_PREFIXES.some(prefix => lower.startsWith(prefix))) {
    return { model, action, method: 'read' }
  }
  if (lower.startsWith('export')) {
    return { model, action, method: 'read' }
  }
  return { model, action, method: 'action' }
}

function toAuditActor(actor: AuthenticatedActor | null | undefined): AuditActorSnapshot | null {
  if (!actor) return null
  const raw = actor as AuthenticatedActor & { prenom?: string | null }
  return {
    userId: actor.userId,
    nom: actor.nom ?? null,
    prenom: raw.prenom ?? null,
    email: actor.email ?? null,
    role: actor.role ?? null,
  }
}

async function safeResolveActor(): Promise<AuditActorSnapshot | null> {
  try {
    const authorizationService = container.resolve(AuthorizationService)
    const actor = await authorizationService.resolveActor()
    return toAuditActor(actor)
  } catch {
    return null
  }
}

async function safeRecord(input: AuditRecordInput): Promise<void> {
  try {
    const service = container.resolve(AuditLogService)
    await service.record(input)
  } catch (error) {
    // Une panne d'audit ne doit jamais bloquer ni faire échouer l'opération métier.
    console.warn(
      '[CDE][AUDIT] Journal indisponible :',
      error instanceof Error ? error.message : String(error),
    )
  }
}

function auditErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.length > 1000 ? `${message.slice(0, 999)}…` : message
}

function shouldLoadSnapshots(method: AuditLogMethod): boolean {
  return method === 'create' || method === 'write' || method === 'unlink' || method === 'action'
}

/**
 * Enregistre un handler IPC.
 *
 * Point de contrôle unique (choke point) de l'autorisation : lorsqu'une liste
 * de rôles est fournie, l'appel est refusé si l'utilisateur authentifié du
 * processus principal n'a pas le rôle requis. L'identité provient toujours de
 * la session validée en base, jamais de la charge utile du renderer.
 *
 * Toutes les opérations sont journalisées dans le journal d'audit local
 * (lectures incluses, hors lectures du journal lui-même pour éviter la boucle).
 */
export function createHandler<T = unknown>(
  ipcChannel: string,
  fn: IpcHandler<T>,
  options: HandlerOptions = {},
): void {
  ipcMain.handle(ipcChannel, async (_event, params: T) =>
    ServiceControllerUtils.controllerAdvice(async () => {
      const startedAt = Date.now()
      const classification = classifyAuditChannel(ipcChannel)
      const model = options.audit?.model ?? classification.model
      const method = options.audit?.method ?? classification.method
      const actionLabel = options.audit?.label ?? auditActionLabel(ipcChannel, method)
      const skipAudit =
        options.audit?.skip === true ||
        (model === 'audit-logs' && method === 'read')

      let actor: AuthenticatedActor | undefined
      let auditActor: AuditActorSnapshot | null = null

      // Pour login/logout, l'acteur doit être capturé AVANT l'opération.
      if (!skipAudit && ipcChannel === 'auth:logout') {
        auditActor = await safeResolveActor()
      }

      // 1. Contrôle d'accès (si une liste de rôles est fournie)
      try {
        actor = options.roles?.length
          ? await authorize(ipcChannel, options.roles)
          : undefined
      } catch (error) {
        if (!skipAudit) {
          const deniedActor = auditActor ?? (await safeResolveActor())
          await safeRecord({
            actor: deniedActor,
            model,
            resId: extractAuditResIdFromParams(params),
            method: error instanceof AuthorizationError ? 'access_denied' : method,
            channel: ipcChannel,
            actionLabel,
            status: error instanceof AuthorizationError ? 'denied' : 'error',
            errorMessage: auditErrorMessage(error),
            durationMs: Date.now() - startedAt,
          })
        }
        throw error
      }

      if (!skipAudit) {
        if (actor) {
          auditActor = toAuditActor(actor)
        } else if (ipcChannel !== 'auth:login' && !auditActor) {
          auditActor = await safeResolveActor()
        }
      }

      // 2. Snapshot avant (uniquement pour les opérations mutantes)
      const paramResId = extractAuditResIdFromParams(params)
      let beforeSnapshot: Record<string, unknown> | null = null
      if (!skipAudit && shouldLoadSnapshots(method) && paramResId) {
        beforeSnapshot = await loadAuditSnapshot(model, paramResId).catch(() => null)
      }

      // 3. Exécution de l'opération métier
      let result: unknown
      try {
        result = await fn(params ?? ({} as T), actor)
      } catch (error) {
        if (!skipAudit) {
          await safeRecord({
            actor: auditActor,
            model,
            resId: paramResId,
            method,
            channel: ipcChannel,
            actionLabel,
            status: error instanceof AuthorizationError ? 'denied' : 'error',
            errorMessage: auditErrorMessage(error),
            durationMs: Date.now() - startedAt,
          })
        }
        throw error
      }

      // 4. Journalisation (asynchrone mais attendue, sans jamais casser l'opération)
      if (!skipAudit) {
        try {
          const resId = extractAuditResId(params, result) ?? paramResId
          let afterSnapshot: Record<string, unknown> | null = null
          if (shouldLoadSnapshots(method) && resId) {
            afterSnapshot = await loadAuditSnapshot(model, resId).catch(() => null)
          }
          if (
            !afterSnapshot &&
            method === 'create' &&
            result &&
            typeof result === 'object' &&
            !Array.isArray(result)
          ) {
            afterSnapshot = result as Record<string, unknown>
          }

          const lines =
            beforeSnapshot || afterSnapshot
              ? diffAuditValues(beforeSnapshot, afterSnapshot)
              : []

          let recordActor = auditActor
          if (
            ipcChannel === 'auth:login' &&
            result &&
            typeof result === 'object' &&
            (result as { user?: unknown }).user &&
            typeof (result as { user?: unknown }).user === 'object'
          ) {
            const user = (result as { user: Record<string, unknown> }).user
            recordActor = {
              userId: (user.id as number | undefined) ?? null,
              nom: (user.nom as string | undefined) ?? null,
              prenom: (user.prenom as string | undefined) ?? null,
              email: (user.email as string | undefined) ?? null,
              role: (user.role as string | undefined) ?? null,
            }
          }

          const metadata = options.audit?.metadata?.(params, result)
          await safeRecord({
            actor: recordActor,
            model,
            resId,
            method,
            channel: ipcChannel,
            actionLabel,
            status: 'success',
            durationMs: Date.now() - startedAt,
            metadata,
            lines,
          })
        } catch (error) {
          console.warn(
            `[CDE][AUDIT] Capture impossible pour « ${ipcChannel} » (modèle ${normalizeAuditModelName(model)}) :`,
            error instanceof Error ? error.message : String(error),
          )
        }
      }

      return result
    })
  )
}
