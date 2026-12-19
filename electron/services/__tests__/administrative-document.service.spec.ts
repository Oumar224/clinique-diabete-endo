import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { container } from 'tsyringe'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { AppDatabaseDatasource } from '../../sqlite-data-source'
import { AdministrativeDocumentService } from '../administrative-document.service'

describe('AdministrativeDocumentService', () => {
  let tempDir: string
  let service: AdministrativeDocumentService
  let datasource: AppDatabaseDatasource

  const year = new Date().getFullYear()

  beforeEach(async () => {
    container.clearInstances()
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-adm-doc-service-'))
    container.register('DB_PATH', { useValue: path.join(tempDir, 'test.db') })
    datasource = container.resolve(AppDatabaseDatasource)
    await datasource.initialize()
    service = container.resolve(AdministrativeDocumentService)
  })

  afterEach(async () => {
    try {
      await datasource.destroy()
    } catch {
      // Ignore teardown errors so temp-dir cleanup always runs.
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })

  it('lists the six seeded types ordered by sort order', async () => {
    const types = await service.getTypes()
    expect(types.map((t) => t.code)).toEqual([
      'DEMANDE_DEVIS', 'NOTE_DE_SERVICE', 'ATTESTATION',
      'COURRIER', 'COMPTE_RENDU', 'BON_DE_COMMANDE',
    ])
    expect(types.every((t) => t.active)).toBe(true)
    expect(types.map((t) => t.sortOrder)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('creates a draft numbered DV-YYYY-0001 then increments', async () => {
    const first = await service.createDocument({
      typeCode: 'DEMANDE_DEVIS',
      subject: '  Demande de devis matériel  ',
      bodyHtml: '  <p>Bonjour</p>  ',
      createdBy: 'user-1',
    })
    expect(first.documentNumber).toBe(`DV-${year}-0001`)
    expect(first.subject).toBe('Demande de devis matériel')
    expect(first.bodyHtml).toBe('<p>Bonjour</p>')
    expect(first.status).toBe('draft')
    expect(first.typeCode).toBe('DEMANDE_DEVIS')
    expect(first.typeLabel).toBe('Demande de devis')
    expect(first.signedAt).toBeNull()
    expect(first.createdBy).toBe('user-1')

    const second = await service.createDocument({
      subject: 'Note interne',
      bodyHtml: '<p>Rappel</p>',
    })
    expect(second.documentNumber).toBe(`DV-${year}-0002`)
    expect(second.typeCode).toBeNull()
    expect(second.typeLabel).toBeNull()
  })

  it('lists documents newest first', async () => {
    const first = await service.createDocument({ subject: 'Premier', bodyHtml: '<p>1</p>' })
    const second = await service.createDocument({ subject: 'Second', bodyHtml: '<p>2</p>' })
    const docs = await service.listDocuments()
    expect(docs.map((d) => d.id)).toEqual([second.id, first.id])
  })

  it('updates a draft, trims fields and revalidates the type', async () => {
    const doc = await service.createDocument({ subject: 'Sujet initial', bodyHtml: '<p>Initial</p>' })
    const updated = await service.updateDocument(doc.id, {
      typeCode: 'NOTE_DE_SERVICE',
      subject: '  Sujet modifié  ',
      bodyHtml: '  <p>Modifié</p>  ',
    })
    expect(updated.subject).toBe('Sujet modifié')
    expect(updated.bodyHtml).toBe('<p>Modifié</p>')
    expect(updated.typeCode).toBe('NOTE_DE_SERVICE')
    expect(updated.typeLabel).toBe('Note de service')
  })

  it('rejects an empty subject on create and update', async () => {
    await expect(service.createDocument({ subject: '   ', bodyHtml: '<p>x</p>' }))
      .rejects.toThrow('Le sujet du document est requis')

    const doc = await service.createDocument({ subject: 'Sujet', bodyHtml: '<p>x</p>' })
    await expect(service.updateDocument(doc.id, { subject: '  ' }))
      .rejects.toThrow('Le sujet du document est requis')
  })

  it('rejects an unknown type code', async () => {
    await expect(service.createDocument({
      typeCode: 'TYPE_INEXISTANT',
      subject: 'Sujet',
      bodyHtml: '<p>x</p>',
    })).rejects.toThrow('Type de document administratif inconnu')
  })

  it('signs a draft by setting status and signed_at', async () => {
    const doc = await service.createDocument({ subject: 'À signer', bodyHtml: '<p>x</p>' })
    const signed = await service.signDocument(doc.id, 'user-1')
    expect(signed.status).toBe('signed')
    expect(signed.signedAt).toBeTruthy()

    await expect(service.signDocument(doc.id)).rejects.toThrow('déjà signé')
  })

  it('locks a signed document against update and delete', async () => {
    const doc = await service.createDocument({ subject: 'Verrouillé', bodyHtml: '<p>x</p>' })
    await service.signDocument(doc.id)

    await expect(service.updateDocument(doc.id, { subject: 'Autre' }))
      .rejects.toThrow('Impossible de modifier un document signé')
    await expect(service.deleteDocument(doc.id))
      .rejects.toThrow('Impossible de supprimer un document signé')
  })

  it('deletes a draft and reports an unknown document', async () => {
    const doc = await service.createDocument({ subject: 'Brouillon', bodyHtml: '<p>x</p>' })
    await service.deleteDocument(doc.id)
    expect(await service.getDocumentById(doc.id)).toBeNull()

    await expect(service.deleteDocument('inconnu')).rejects.toThrow('Document administratif introuvable')
  })
})
