import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Kysely, sql } from 'kysely'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { InternalAlertService } from '../internal-alert.service'
import { up as up138, down as down138 } from '../../migrations/138-create-internal-alerts'

async function createDb(): Promise<Kysely<any>> {
  const db = new Kysely<any>({ dialect: new NodeSqliteDialect(':memory:') })
  await up138(db)
  return db
}

describe('InternalAlertService', () => {
  let db: Kysely<any>
  let service: InternalAlertService

  beforeEach(async () => {
    db = await createDb()
    service = new InternalAlertService({ getInstance: () => db } as any)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
  })

  it('crée une alerte ciblée par rôle et la liste uniquement pour les destinataires', async () => {
    const alert = await service.create(
      { title: 'Réunion', message: 'Réunion à 14h', severity: 'warning', targetRoles: ['MEDECIN'] },
      { userId: 1, role: 'ADMIN', nom: 'Admin', prenom: 'Super' },
    )
    expect(alert.id).toBeTruthy()
    expect(alert.createdByName).toBe('Super Admin')
    expect(alert.targetRoles).toEqual(['MEDECIN'])

    const forMedecin = await service.listForUser(10, 'MEDECIN')
    expect(forMedecin).toHaveLength(1)
    expect(forMedecin[0].read).toBe(false)

    const forSecretaire = await service.listForUser(11, 'SECRETAIRE')
    expect(forSecretaire).toHaveLength(0)

    // Alerte sans cible = visible par tous
    await service.create({ title: 'Générale', message: 'Info à tous' })
    expect(await service.listForUser(11, 'SECRETAIRE')).toHaveLength(1)
    expect(await service.listForUser(10, 'MEDECIN')).toHaveLength(2)
  })

  it('gère lu / non lu par utilisateur et marquage global', async () => {
    const a1 = await service.create({ title: 'A1', message: 'M1' })
    const a2 = await service.create({ title: 'A2', message: 'M2' })
    await service.markRead(a1.id, 5)
    let list = await service.listForUser(5, 'MEDECIN')
    expect(list.find(a => a.id === a1.id)?.read).toBe(true)
    expect(list.find(a => a.id === a2.id)?.read).toBe(false)

    // Un autre utilisateur n'est pas impacté
    expect((await service.listForUser(6, 'MEDECIN')).every(a => !a.read)).toBe(true)

    const updated = await service.markAllRead(5, 'MEDECIN')
    expect(updated).toBe(1)
    list = await service.listForUser(5, 'MEDECIN')
    expect(list.every(a => a.read)).toBe(true)
  })

  it('désactive une alerte et masque les alertes expirées', async () => {
    const alert = await service.create({ title: 'A', message: 'M' })
    await service.deactivate(alert.id)
    expect(await service.listForUser(1, 'ADMIN')).toHaveLength(0)
    expect(await service.listAll()).toHaveLength(1)

    await service.create({ title: 'Expirée', message: 'M', expiresAt: '2020-01-01T00:00:00.000Z' })
    expect(await service.listForUser(1, 'ADMIN')).toHaveLength(0)
  })

  it('valide les champs et les rôles cibles', async () => {
    await expect(service.create({ title: '', message: 'M' })).rejects.toThrow(/titre/)
    await expect(service.create({ title: 'T', message: '' })).rejects.toThrow(/message/)
    await expect(service.create({ title: 'T', message: 'M', severity: 'bad' as any })).rejects.toThrow(/Niveau/)
    await expect(service.create({ title: 'T', message: 'M', targetRoles: ['INCONNU'] })).rejects.toThrow(/Rôle/)
  })

  it('down 138 supprime les tables', async () => {
    await down138(db)
    const tables = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'internal_alert%'
    `.execute(db)
    expect(tables.rows).toHaveLength(0)
  })
})
