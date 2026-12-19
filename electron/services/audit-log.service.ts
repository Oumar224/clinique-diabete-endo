import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import { type Kysely, sql } from 'kysely'
import * as ExcelJS from 'exceljs'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { AuditLogEntity } from '../entities/audit-log.entity'
import { AuditLogLineEntity } from '../entities/audit-log-line.entity'
import {
  maskAuditLines,
  type AuditMaskableLine,
} from '../utils/audit-masking'
import { diffAuditValues } from '../utils/audit-diff'
import {
  auditActionLabel,
  auditObjectLabel,
  auditRoleLabel,
  auditStatusLabel,
} from '../utils/audit-labels'
import type {
  AuditActorSnapshot,
  AuditLogDetailDTO,
  AuditLogExportFormat,
  AuditLogExportResult,
  AuditLogListFilters,
  AuditLogListQuery,
  AuditLogListResult,
  AuditLogMethod,
  AuditLogStatus,
} from '../dto/audit-log.dto'

/** Tables locales d'audit (hors schéma `DB`, non synchronisées Automerge). */
interface AuditLogSchema {
  audit_log: AuditLogEntity
  audit_log_line: AuditLogLineEntity
}

export const AUDIT_RETENTION_SETTING_KEY = 'audit_retention_days'
export const DEFAULT_AUDIT_RETENTION_DAYS = 7
export const MIN_AUDIT_RETENTION_DAYS = 1
export const MAX_AUDIT_RETENTION_DAYS = 3650
const DEFAULT_PAGE_SIZE = 50
const MAX_PAGE_SIZE = 500
const MAX_EXPORT_ROWS = 50000
const DAY_MS = 24 * 60 * 60 * 1000

export interface AuditRecordInput {
  actor?: AuditActorSnapshot | null
  model: string
  resId?: string | number | null
  method: AuditLogMethod
  channel: string
  actionLabel?: string | null
  status?: AuditLogStatus
  errorMessage?: string | null
  durationMs?: number | null
  metadata?: unknown
  metadataJson?: string | null
  lines?: Array<AuditMaskableLine | {
    field: string
    oldValue: string | null
    newValue: string | null
    valueType?: string
  }>
  deviceId?: string | null
}

function clampRetentionDays(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_AUDIT_RETENTION_DAYS
  const int = Math.trunc(parsed)
  if (int < MIN_AUDIT_RETENTION_DAYS) return MIN_AUDIT_RETENTION_DAYS
  if (int > MAX_AUDIT_RETENTION_DAYS) return MAX_AUDIT_RETENTION_DAYS
  return int
}

function clampPageSize(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_PAGE_SIZE
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(parsed)))
}

function clampPage(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 1
  return Math.trunc(parsed)
}

function resolveFrom(value: string | null | undefined): string | null {
  if (!value) return null
  const raw = String(value).trim()
  if (!raw) return null
  // Date seule (AAAA-MM-JJ) → début de journée UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00.000Z`
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : date.toISOString()
}

function resolveTo(value: string | null | undefined): string | null {
  if (!value) return null
  const raw = String(value).trim()
  if (!raw) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T23:59:59.999Z`
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : date.toISOString()
}

function csvEscape(value: unknown): string {
  if (value == null) return ''
  const text = String(value)
  if (/[",\r\n;]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

@singleton()
export class AuditLogService {
  public db: Kysely<DB>
  private purgeTimer: ReturnType<typeof setInterval> | null = null

  constructor(@inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource) {
    this.db = datasource.getInstance()
  }

  private get auditDb(): Kysely<AuditLogSchema> {
    return this.db as unknown as Kysely<AuditLogSchema>
  }

  // ─── Écriture ───────────────────────────────────────────────────

  /**
   * Enregistre une entrée d'audit et ses lignes de diff.
   * Ne lève JAMAIS : une panne du journal ne doit pas bloquer l'opération métier.
   */
  async record(input: AuditRecordInput): Promise<string | null> {
    try {
      const id = crypto.randomUUID()
      const timestamp = new Date().toISOString()
      const actor = input.actor ?? null
      const rawLines = (input.lines ?? []).map(line => ({
        field: line.field,
        oldValue: line.oldValue ?? null,
        newValue: line.newValue ?? null,
        masked: 'masked' in line ? Boolean(line.masked) : false,
        valueType: 'valueType' in line && line.valueType ? line.valueType : 'string',
      }))
      const maskedLines = maskAuditLines(input.model, rawLines)

      let metadataJson: string | null = input.metadataJson ?? null
      if (metadataJson == null && input.metadata !== undefined) {
        try {
          metadataJson = JSON.stringify(input.metadata)
        } catch {
          metadataJson = null
        }
      }

      await this.auditDb
        .insertInto('audit_log')
        .values({
          id,
          timestamp,
          user_id: actor?.userId == null ? null : Number(actor.userId),
          user_nom: actor?.nom ?? null,
          user_prenom: actor?.prenom ?? null,
          user_email: actor?.email ?? null,
          user_role: actor?.role ?? null,
          model: input.model,
          res_id: input.resId == null ? null : String(input.resId),
          method: input.method,
          channel: input.channel,
          action_label: input.actionLabel ?? null,
          status: input.status ?? 'success',
          error_message: input.errorMessage ?? null,
          duration_ms: input.durationMs == null ? null : Math.max(0, Math.trunc(input.durationMs)),
          metadata_json: metadataJson,
          device_id: input.deviceId ?? null,
          synced_at: null,
        } as any)
        .execute()

      if (maskedLines.length > 0) {
        await this.auditDb
          .insertInto('audit_log_line')
          .values(
            maskedLines.map(line => ({
              log_id: id,
              field: line.field,
              old_value: line.oldValue ?? null,
              new_value: line.newValue ?? null,
              masked: line.masked ? 1 : 0,
              value_type: line.valueType || 'string',
            })) as any,
          )
          .execute()
      }

      return id
    } catch (error) {
      console.warn(
        '[CDE][AUDIT] Échec d’écriture du journal d’audit :',
        error instanceof Error ? error.message : String(error),
      )
      return null
    }
  }

  // ─── Lecture / filtres ─────────────────────────────────────────

  private buildFilteredQuery(filters: AuditLogListFilters) {
    let query = this.auditDb.selectFrom('audit_log')
    const userIdRaw = filters.userId
    if (userIdRaw != null && String(userIdRaw).trim() !== '') {
      const numeric = Number(userIdRaw)
      if (Number.isFinite(numeric)) {
        query = query.where('user_id', '=', numeric)
      }
    }
    if (filters.model) {
      query = query.where('model', '=', String(filters.model))
    }
    if (filters.method) {
      query = query.where('method', '=', String(filters.method))
    }
    if (filters.status) {
      query = query.where('status', '=', String(filters.status))
    }
    const from = resolveFrom(filters.from)
    if (from) query = query.where('timestamp', '>=', from)
    const to = resolveTo(filters.to)
    if (to) query = query.where('timestamp', '<=', to)
    const search = filters.search ? String(filters.search).trim() : ''
    if (search) {
      const pattern = `%${search}%`
      query = query.where((eb) =>
        eb.or([
          eb('action_label', 'like', pattern),
          eb('model', 'like', pattern),
          eb('channel', 'like', pattern),
          eb('res_id', 'like', pattern),
          eb('user_nom', 'like', pattern),
          eb('user_prenom', 'like', pattern),
          eb('user_email', 'like', pattern),
          eb('error_message', 'like', pattern),
          eb('metadata_json', 'like', pattern),
        ]),
      )
    }
    return query
  }

  async list(query: AuditLogListQuery = {}): Promise<AuditLogListResult> {
    const page = clampPage(query.page)
    const pageSize = clampPageSize(query.pageSize)
    const filtered = this.buildFilteredQuery(query)

    const countRow = await filtered
      .select(sql<number>`count(*)`.as('count'))
      .executeTakeFirst()
    const total = Number((countRow as any)?.count ?? 0)

    const rows = await filtered
      .selectAll()
      .orderBy('timestamp', 'desc')
      .orderBy('id', 'desc')
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .execute()

    return {
      items: AuditLogEntity.toDtos(rows as unknown as AuditLogEntity[]),
      total,
      page,
      pageSize,
    }
  }

  async getById(id: string): Promise<AuditLogDetailDTO | null> {
    if (!id) return null
    const row = await this.auditDb
      .selectFrom('audit_log')
      .selectAll()
      .where('id', '=', String(id))
      .executeTakeFirst()
    if (!row) return null

    const lines = await this.auditDb
      .selectFrom('audit_log_line')
      .selectAll()
      .where('log_id', '=', String(id))
      .orderBy('id', 'asc')
      .execute()

    const dto = AuditLogEntity.toDto(row as unknown as AuditLogEntity)
    return {
      ...dto,
      lines: AuditLogLineEntity.toDtos(lines as unknown as AuditLogLineEntity[]),
    }
  }

  // ─── Export ────────────────────────────────────────────────────

  async exportLogs(
    format: AuditLogExportFormat,
    filters: AuditLogListFilters = {},
  ): Promise<AuditLogExportResult> {
    const rows = await this.buildFilteredQuery(filters)
      .selectAll()
      .orderBy('timestamp', 'desc')
      .orderBy('id', 'desc')
      .limit(MAX_EXPORT_ROWS)
      .execute()
    const items = AuditLogEntity.toDtos(rows as unknown as AuditLogEntity[])
    const dateStamp = new Date().toISOString().slice(0, 10)

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'Clinique Diabète & Endocrinologie'
      workbook.created = new Date()
      const sheet = workbook.addWorksheet('Journal d\'activité')
      sheet.columns = [
        { header: 'Date/Heure', key: 'timestamp', width: 24 },
        { header: 'Utilisateur', key: 'user', width: 28 },
        { header: 'Rôle', key: 'userRole', width: 18 },
        { header: 'Action', key: 'action', width: 30 },
        { header: 'Objet concerné', key: 'object', width: 28 },
        { header: 'Statut', key: 'status', width: 14 },
        { header: 'Message d’erreur', key: 'errorMessage', width: 40 },
        // Colonnes techniques (assistance)
        { header: 'Modèle technique', key: 'model', width: 22 },
        { header: 'Identifiant', key: 'resId', width: 18 },
        { header: 'Méthode technique', key: 'method', width: 14 },
        { header: 'Canal technique', key: 'channel', width: 30 },
        { header: 'Durée (ms)', key: 'durationMs', width: 12 },
      ]
      sheet.getRow(1).font = { bold: true }
      for (const item of items) {
        sheet.addRow({
          timestamp: item.timestamp,
          user: [item.userPrenom, item.userNom].filter(Boolean).join(' ') || '',
          userRole: auditRoleLabel(item.userRole),
          action: auditActionLabel(item.channel, item.method),
          object: auditObjectLabel(item.model, item.resId),
          status: auditStatusLabel(item.status),
          errorMessage: item.errorMessage ?? '',
          model: item.model,
          resId: item.resId ?? '',
          method: item.method,
          channel: item.channel,
          durationMs: item.durationMs ?? '',
        })
      }
      const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer
      return {
        success: true,
        fileName: `journal-activite-${dateStamp}.xlsx`,
        contentBase64: Buffer.from(buffer).toString('base64'),
      }
    }

    const headers = [
      'Date/Heure', 'Utilisateur', 'Rôle', 'Action', 'Objet concerné', 'Statut',
      'Message d’erreur',
      // Colonnes techniques (assistance)
      'Modèle technique', 'Identifiant', 'Méthode technique', 'Canal technique',
      'Action enregistrée', 'Durée (ms)', 'Métadonnées', 'Appareil', 'Synchronisé',
    ]
    const lines = [headers.join(';')]
    for (const item of items) {
      lines.push(
        [
          item.timestamp,
          [item.userPrenom, item.userNom].filter(Boolean).join(' '),
          auditRoleLabel(item.userRole),
          auditActionLabel(item.channel, item.method),
          auditObjectLabel(item.model, item.resId),
          auditStatusLabel(item.status),
          item.errorMessage ?? '',
          item.model,
          item.resId ?? '',
          item.method,
          item.channel,
          item.actionLabel ?? '',
          item.durationMs ?? '',
          item.metadataJson ?? '',
          item.deviceId ?? '',
          item.syncedAt ?? '',
        ]
          .map(csvEscape)
          .join(';'),
      )
    }
    const csv = `\uFEFF${lines.join('\r\n')}\r\n`
    return {
      success: true,
      fileName: `journal-activite-${dateStamp}.csv`,
      contentBase64: Buffer.from(csv, 'utf-8').toString('base64'),
    }
  }

  // ─── Purge / rétention ─────────────────────────────────────────

  /**
   * Supprime les entrées antérieures à `before`.
   * @returns le nombre d'entrées supprimées.
   */
  async purgeBefore(before: string | Date): Promise<number> {
    const cutoff = before instanceof Date ? before.toISOString() : resolveFrom(String(before)) ?? String(before)
    const deletedRow = await this.auditDb
      .selectFrom('audit_log')
      .select(sql<number>`count(*)`.as('count'))
      .where('timestamp', '<', cutoff)
      .executeTakeFirst()
    const toDelete = Number((deletedRow as any)?.count ?? 0)
    if (toDelete === 0) return 0

    await sql`
      DELETE FROM audit_log_line
      WHERE log_id IN (SELECT id FROM audit_log WHERE timestamp < ${cutoff})
    `.execute(this.db)
    await sql`DELETE FROM audit_log WHERE timestamp < ${cutoff}`.execute(this.db)
    return toDelete
  }

  /** Supprime toutes les entrées du journal (purge manuelle sans date). */
  async purgeAll(): Promise<number> {
    const countRow = await this.auditDb
      .selectFrom('audit_log')
      .select(sql<number>`count(*)`.as('count'))
      .executeTakeFirst()
    const total = Number((countRow as any)?.count ?? 0)
    if (total === 0) return 0
    await sql`DELETE FROM audit_log_line`.execute(this.db)
    await sql`DELETE FROM audit_log`.execute(this.db)
    return total
  }

  async purgeByRetention(now: Date = new Date()): Promise<number> {
    const days = await this.getRetentionDays()
    const cutoff = new Date(now.getTime() - days * DAY_MS)
    return this.purgeBefore(cutoff)
  }

  async getRetentionDays(): Promise<number> {
    try {
      const row = await sql<{ value: string }>`
        SELECT value FROM app_settings WHERE key = ${AUDIT_RETENTION_SETTING_KEY}
      `.execute(this.db)
      const raw = row.rows[0]?.value
      return raw == null ? DEFAULT_AUDIT_RETENTION_DAYS : clampRetentionDays(raw)
    } catch {
      return DEFAULT_AUDIT_RETENTION_DAYS
    }
  }

  async setRetentionDays(days: number): Promise<number> {
    const value = Number(days)
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < MIN_AUDIT_RETENTION_DAYS || value > MAX_AUDIT_RETENTION_DAYS) {
      throw new Error(
        `Durée de rétention invalide (attendu : entier entre ${MIN_AUDIT_RETENTION_DAYS} et ${MAX_AUDIT_RETENTION_DAYS} jours).`,
      )
    }
    await sql`
      INSERT INTO app_settings (key, value) VALUES (${AUDIT_RETENTION_SETTING_KEY}, ${String(value)})
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `.execute(this.db)
    return value
  }

  /**
   * Purge selon la rétention courante puis planifie une purge quotidienne.
   * Idempotent : un seul timer actif à la fois. Retourne la fonction d'arrêt.
   */
  startAutoPurge(intervalMs: number = DAY_MS): () => void {
    if (this.purgeTimer) {
      clearInterval(this.purgeTimer)
      this.purgeTimer = null
    }
    this.purgeByRetention().catch(error => {
      console.warn('[CDE][AUDIT] Purge automatique échouée :', error instanceof Error ? error.message : String(error))
    })
    this.purgeTimer = setInterval(() => {
      this.purgeByRetention().catch(error => {
        console.warn('[CDE][AUDIT] Purge automatique échouée :', error instanceof Error ? error.message : String(error))
      })
    }, intervalMs)
    if (typeof this.purgeTimer === 'object' && this.purgeTimer && 'unref' in this.purgeTimer) {
      (this.purgeTimer as any).unref?.()
    }
    return () => {
      if (this.purgeTimer) {
        clearInterval(this.purgeTimer)
        this.purgeTimer = null
      }
    }
  }
}

/** Re-export utilitaire pour les tests / intégrations. */
export { diffAuditValues }
