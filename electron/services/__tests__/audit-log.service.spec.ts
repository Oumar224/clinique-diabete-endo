import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { AuditLogService, DEFAULT_AUDIT_RETENTION_DAYS } from '../audit-log.service'
import { MASKED_VALUE } from '../../utils/audit-masking'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await sql`
    CREATE TABLE audit_log (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      user_id INTEGER,
      user_nom TEXT,
      user_prenom TEXT,
      user_email TEXT,
      user_role TEXT,
      model TEXT NOT NULL,
      res_id TEXT,
      method TEXT NOT NULL,
      channel TEXT NOT NULL,
      action_label TEXT,
      status TEXT NOT NULL DEFAULT 'success',
      error_message TEXT,
      duration_ms INTEGER,
      metadata_json TEXT,
      device_id TEXT,
      synced_at TEXT
    )
  `.execute(db)
  await sql`
    CREATE TABLE audit_log_line (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      log_id TEXT NOT NULL REFERENCES audit_log(id) ON DELETE CASCADE,
      field TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      masked INTEGER NOT NULL DEFAULT 0,
      value_type TEXT NOT NULL DEFAULT 'string'
    )
  `.execute(db)
  await sql`CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`.execute(db)
  return db
}

describe('AuditLogService', () => {
  let db: Kysely<any>
  let service: AuditLogService

  beforeEach(async () => {
    db = await createDb()
    service = new AuditLogService({ getInstance: () => db } as any)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
  })

  it('enregistre une entrée avec acteur et lignes masquées pour un modèle médical', async () => {
    const id = await service.record({
      actor: { userId: 3, nom: 'Diallo', prenom: 'Aïssatou', email: 'a@b.c', role: 'MEDECIN' },
      model: 'patient',
      resId: 42,
      method: 'write',
      channel: 'patients:update',
      actionLabel: 'update',
      status: 'success',
      durationMs: 12,
      lines: [
        { field: 'nom', oldValue: 'Dupont', newValue: 'Diallo', valueType: 'string' },
        { field: 'telephone', oldValue: '600', newValue: '620', valueType: 'string' },
      ],
    })
    expect(id).toBeTruthy()

    const detail = await service.getById(id!)
    expect(detail).not.toBeNull()
    expect(detail!.userId).toBe(3)
    expect(detail!.userNom).toBe('Diallo')
    expect(detail!.userPrenom).toBe('Aïssatou')
    expect(detail!.model).toBe('patient')
    expect(detail!.resId).toBe('42')
    expect(detail!.method).toBe('write')
    expect(detail!.status).toBe('success')
    expect(detail!.durationMs).toBe(12)
    expect(detail!.lines).toHaveLength(2)
    expect(detail!.lines[0]).toMatchObject({
      field: 'nom',
      oldValue: MASKED_VALUE,
      newValue: MASKED_VALUE,
      masked: true,
    })
  })

  it('conserve les valeurs d’un modèle de configuration mais masque les secrets', async () => {
    const id = await service.record({
      model: 'settings',
      method: 'write',
      channel: 'settings:set',
      lines: [
        { field: 'currency', oldValue: 'GNF', newValue: 'EUR', valueType: 'string' },
        { field: 'smtp_password', oldValue: 'old-secret', newValue: 'new-secret', valueType: 'string' },
      ],
    })
    const detail = await service.getById(id!)
    expect(detail!.lines[0]).toMatchObject({ field: 'currency', oldValue: 'GNF', newValue: 'EUR', masked: false })
    expect(detail!.lines[1]).toMatchObject({
      field: 'smtp_password',
      oldValue: MASKED_VALUE,
      newValue: MASKED_VALUE,
      masked: true,
    })
  })

  it('ne lève jamais en cas de panne d’écriture', async () => {
    await db.destroy()
    const id = await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })
    expect(id).toBeNull()
  })

  it('liste avec filtres et pagination', async () => {
    await service.record({ actor: { userId: 1, role: 'ADMIN' }, model: 'patient', method: 'read', channel: 'patients:list', status: 'success', actionLabel: 'Lister patients' })
    await service.record({ actor: { userId: 2, role: 'MEDECIN' }, model: 'encounter', method: 'create', channel: 'encounters:create', status: 'error', errorMessage: 'boom' })
    await service.record({ actor: { userId: 1, role: 'ADMIN' }, model: 'patient', method: 'write', channel: 'patients:update', status: 'success' })

    const byUser = await service.list({ userId: 1 })
    expect(byUser.total).toBe(2)
    expect(byUser.items.every(i => i.userId === 1)).toBe(true)

    const byModel = await service.list({ model: 'encounter' })
    expect(byModel.total).toBe(1)
    expect(byModel.items[0].method).toBe('create')

    const byStatus = await service.list({ status: 'error' })
    expect(byStatus.total).toBe(1)
    expect(byStatus.items[0].errorMessage).toBe('boom')

    const search = await service.list({ search: 'Lister' })
    expect(search.total).toBe(1)

    const page = await service.list({ page: 2, pageSize: 2 })
    expect(page.total).toBe(3)
    expect(page.items).toHaveLength(1)
    expect(page.page).toBe(2)
    expect(page.pageSize).toBe(2)
  })

  it('filtre par période from/to', async () => {
    const oldId = await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })
    await sql`UPDATE audit_log SET timestamp = '2026-01-01T10:00:00.000Z' WHERE id = ${oldId}`.execute(db)
    await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })

    const jan = await service.list({ from: '2026-01-01', to: '2026-01-01' })
    expect(jan.total).toBe(1)
    const recent = await service.list({ from: '2026-02-01' })
    expect(recent.total).toBe(1)
  })

  it('getById retourne null si introuvable', async () => {
    expect(await service.getById('inconnu')).toBeNull()
  })

  it('exporte en CSV et XLSX en base64', async () => {
    await service.record({ actor: { userId: 1, nom: 'Admin', role: 'ADMIN' }, model: 'patient', method: 'create', channel: 'patients:create', actionLabel: 'Créer patient' })
    await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })

    const csv = await service.exportLogs('csv', {})
    expect(csv.success).toBe(true)
    expect(csv.fileName).toMatch(/\.csv$/)
    const csvText = Buffer.from(csv.contentBase64, 'base64').toString('utf-8')
    expect(csvText).toContain('Date/Heure;Utilisateur;Rôle;Action;Objet concerné;Statut')
    expect(csvText).toContain('Création')
    expect(csvText).toContain('Patient')
    expect(csvText).toContain('Réussi')
    expect(csvText.split('\n').length).toBeGreaterThanOrEqual(3)

    const xlsx = await service.exportLogs('xlsx', {})
    expect(xlsx.success).toBe(true)
    expect(xlsx.fileName).toMatch(/\.xlsx$/)
    const buffer = Buffer.from(xlsx.contentBase64, 'base64')
    expect(buffer.length).toBeGreaterThan(100)
    // signature ZIP/XLSX
    expect(buffer[0]).toBe(0x50)
    expect(buffer[1]).toBe(0x4b)
  })

  it('rétention par défaut 7 jours, configurable et bornée', async () => {
    expect(await service.getRetentionDays()).toBe(DEFAULT_AUDIT_RETENTION_DAYS)
    expect(DEFAULT_AUDIT_RETENTION_DAYS).toBe(7)

    expect(await service.setRetentionDays(30)).toBe(30)
    expect(await service.getRetentionDays()).toBe(30)

    await expect(service.setRetentionDays(0)).rejects.toThrow()
    await expect(service.setRetentionDays(3651)).rejects.toThrow()
    await expect(service.setRetentionDays(1.5)).rejects.toThrow()
  })

  it('purge avant une date, par rétention et purge totale', async () => {
    const oldId = await service.record({
      model: 'patient',
      method: 'write',
      channel: 'patients:update',
      lines: [{ field: 'nom', oldValue: 'A', newValue: 'B' }],
    })
    await sql`UPDATE audit_log SET timestamp = '2025-01-01T00:00:00.000Z' WHERE id = ${oldId}`.execute(db)
    await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })

    const deleted = await service.purgeBefore('2025-06-01')
    expect(deleted).toBe(1)
    const count = await sql<{ c: number }>`SELECT count(*) AS c FROM audit_log`.execute(db)
    expect(count.rows[0].c).toBe(1)
    const lines = await sql<{ c: number }>`SELECT count(*) AS c FROM audit_log_line`.execute(db)
    expect(lines.rows[0].c).toBe(0)

    // purge par rétention (7 jours) : l'entrée récente reste
    expect(await service.purgeByRetention()).toBe(0)

    // purge totale
    expect(await service.purgeAll()).toBe(1)
    const after = await sql<{ c: number }>`SELECT count(*) AS c FROM audit_log`.execute(db)
    expect(after.rows[0].c).toBe(0)
  })

  it('purgeByRetention supprime au-delà de la rétention configurée', async () => {
    const oldId = await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })
    const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
    await sql`UPDATE audit_log SET timestamp = ${oldDate} WHERE id = ${oldId}`.execute(db)
    await service.record({ model: 'patient', method: 'read', channel: 'patients:list' })

    expect(await service.purgeByRetention()).toBe(1)
    const list = await service.list({})
    expect(list.total).toBe(1)
  })
})
