import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import { type Kysely, sql } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import type {
  CreateInternalAlertParams,
  InternalAlertDTO,
  InternalAlertSeverity,
} from '../dto/internal-alert.dto'

const VALID_SEVERITIES: readonly InternalAlertSeverity[] = ['info', 'warning', 'critical']
const VALID_ROLES = ['ADMIN', 'MEDECIN', 'SECRETAIRE', 'PHARMACIEN', 'COMPTABLE', 'INFIRMIER']

function parseJsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  try {
    const parsed = JSON.parse(String(raw ?? '[]'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function toDto(row: any, read: boolean, readAt: string | null): InternalAlertDTO {
  return {
    id: String(row.id),
    title: String(row.title),
    message: String(row.message),
    severity: (VALID_SEVERITIES.includes(row.severity) ? row.severity : 'info') as InternalAlertSeverity,
    targetRoles: parseJsonArray<string>(row.target_roles),
    targetUserIds: parseJsonArray<number>(row.target_user_ids).map(Number).filter(Number.isFinite),
    createdBy: row.created_by == null ? null : Number(row.created_by),
    createdByName: row.created_by_name ?? null,
    createdAt: String(row.created_at),
    expiresAt: row.expires_at ?? null,
    isActive: Boolean(row.is_active),
    read,
    readAt,
  }
}

@singleton()
export class InternalAlertService {
  public db: Kysely<DB>

  constructor(@inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource) {
    this.db = datasource.getInstance()
  }

  private isVisibleTo(row: any, userId: number, role: string): boolean {
    if (!row.is_active) return false
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return false
    const roles = parseJsonArray<string>(row.target_roles)
    const userIds = parseJsonArray<number>(row.target_user_ids).map(Number)
    if (roles.length === 0 && userIds.length === 0) return true
    if (userIds.includes(Number(userId))) return true
    return roles.includes(role)
  }

  /** Liste des alertes actives visibles par l'utilisateur, avec état lu/non lu. */
  async listForUser(userId: number, role: string): Promise<InternalAlertDTO[]> {
    const res = await sql<any>`
      SELECT a.*, r.read_at AS read_at
      FROM internal_alert a
      LEFT JOIN internal_alert_read r ON r.alert_id = a.id AND r.user_id = ${userId}
      ORDER BY a.created_at DESC
    `.execute(this.db)
    return res.rows
      .filter(row => this.isVisibleTo(row, userId, role))
      .map(row => toDto(row, Boolean(row.read_at), row.read_at ?? null))
  }

  async listAll(): Promise<InternalAlertDTO[]> {
    const res = await sql<any>`
      SELECT a.*, NULL AS read_at FROM internal_alert a ORDER BY a.created_at DESC
    `.execute(this.db)
    return res.rows.map(row => toDto(row, false, null))
  }

  async create(
    params: CreateInternalAlertParams,
    actor: { userId: number; role?: string; nom?: string | null; prenom?: string | null } | null = null,
  ): Promise<InternalAlertDTO> {
    const title = String(params.title ?? '').trim()
    const message = String(params.message ?? '').trim()
    if (!title) throw new Error('Le titre de l’alerte est requis.')
    if (!message) throw new Error('Le message de l’alerte est requis.')
    const severity = (params.severity ?? 'info') as InternalAlertSeverity
    if (!VALID_SEVERITIES.includes(severity)) throw new Error('Niveau d’alerte invalide.')
    const targetRoles = Array.from(new Set((params.targetRoles ?? []).map(r => String(r).toUpperCase()))).filter(Boolean)
    for (const role of targetRoles) {
      if (!VALID_ROLES.includes(role)) throw new Error(`Rôle cible invalide : ${role}`)
    }
    const targetUserIds = Array.from(new Set((params.targetUserIds ?? []).map(Number).filter(Number.isFinite)))
    if (params.expiresAt) {
      const time = new Date(params.expiresAt).getTime()
      if (Number.isNaN(time)) throw new Error('Date d’expiration invalide.')
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const createdByName = actor
      ? [actor.prenom, actor.nom].filter(Boolean).join(' ').trim() || null
      : null
    await sql`
      INSERT INTO internal_alert
        (id, title, message, severity, target_roles, target_user_ids, created_by, created_by_name, created_at, expires_at, is_active)
      VALUES
        (${id}, ${title}, ${message}, ${severity}, ${JSON.stringify(targetRoles)}, ${JSON.stringify(targetUserIds)},
         ${actor?.userId ?? null}, ${createdByName}, ${now}, ${params.expiresAt ?? null}, 1)
    `.execute(this.db)

    const res = await sql<any>`SELECT * FROM internal_alert WHERE id = ${id}`.execute(this.db)
    return toDto(res.rows[0], false, null)
  }

  async markRead(alertId: string, userId: number): Promise<boolean> {
    const alert = await sql<any>`SELECT id FROM internal_alert WHERE id = ${alertId}`.execute(this.db)
    if (alert.rows.length === 0) throw new Error('Alerte introuvable.')
    await sql`
      INSERT OR IGNORE INTO internal_alert_read (alert_id, user_id, read_at)
      VALUES (${alertId}, ${userId}, ${new Date().toISOString()})
    `.execute(this.db)
    return true
  }

  async markAllRead(userId: number, role: string): Promise<number> {
    const alerts = await this.listForUser(userId, role)
    const unread = alerts.filter(a => !a.read)
    for (const alert of unread) {
      await sql`
        INSERT OR IGNORE INTO internal_alert_read (alert_id, user_id, read_at)
        VALUES (${alert.id}, ${userId}, ${new Date().toISOString()})
      `.execute(this.db)
    }
    return unread.length
  }

  /** Désactive (archive) une alerte — réservé ADMIN côté handler. */
  async deactivate(alertId: string): Promise<boolean> {
    const existing = await sql<any>`SELECT id FROM internal_alert WHERE id = ${alertId}`.execute(this.db)
    if (existing.rows.length === 0) throw new Error('Alerte introuvable.')
    await sql`UPDATE internal_alert SET is_active = 0 WHERE id = ${alertId}`.execute(this.db)
    return true
  }
}
