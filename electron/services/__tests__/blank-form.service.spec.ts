import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { container } from 'tsyringe'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { AppDatabaseDatasource } from '../../sqlite-data-source'
import { BlankFormService, validateFormData } from '../blank-form.service'

describe('BlankFormService', () => {
  let tempDir: string
  let service: BlankFormService
  let datasource: AppDatabaseDatasource

  beforeEach(async () => {
    container.clearInstances()
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-blank-form-service-'))
    container.register('DB_PATH', { useValue: path.join(tempDir, 'test.db') })
    datasource = container.resolve(AppDatabaseDatasource)
    await datasource.initialize()
    service = container.resolve(BlankFormService)
    const db = datasource.getInstance()
    const patient = await db.insertInto('patient' as any).values({
      civilite: 'M', nom: 'Doe', prenom: 'John',
      date_naissance: '1990-01-01', nir: 'N-BF-1', telephone: '123',
    } as any).returning('id').executeTakeFirstOrThrow()
    ;(globalThis as any).__bfPatientId = String(patient.id)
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

  it('lists only active templates by default', async () => {
    const templates = await service.listTemplates()
    expect(templates).toHaveLength(8)
    expect(templates.every((t) => t.active)).toBe(true)
  })

  it('filters templates by category', async () => {
    const templates = await service.listTemplates('protocole')
    expect(templates.map((t) => t.code)).toEqual([
      'protocole-insuline-lente', 'protocole-insuline-semi-lente',
    ])
  })

  it('reports all templates including inactive ones for the settings manager', async () => {
    const first = (await service.listAllTemplates())[0]
    await service.updateTemplate({ id: first.id, active: false })
    expect((await service.listTemplates()).some((t) => t.id === first.id)).toBe(false)
    expect((await service.listAllTemplates()).find((t) => t.id === first.id)?.active).toBe(false)
  })

  it('rejects a duplicate template code', async () => {
    const existing = (await service.listAllTemplates())[0]
    await expect(service.createTemplate({
      code: existing.code, label: 'Doublon', category: 'fiche',
      formSchema: { sections: [] },
    })).rejects.toThrow('Code déjà utilisé')
  })

  it('validates required fields against the schema', () => {
    const schema = { sections: [{ key: 's', fields: [
      { key: 'nom', label: 'Nom', type: 'text' as const, required: true },
    ] }] }
    expect(() => validateFormData(schema, { nom: 'Doe' })).not.toThrow()
    expect(() => validateFormData(schema, {})).toThrow('Champs requis : Nom')
  })

  it('creates a draft with prefilled data and joins the template label', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates())[0]
    const doc = await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', prenom: 'John', age: 45, date: '2026-11-28',
    })
    expect(doc.status).toBe('draft')
    expect(doc.formData).toEqual({ nom: 'Doe', prenom: 'John', age: 45, date: '2026-11-28' })
    expect(doc.templateLabel).toBe(template.label)
    expect(doc.templateCode).toBe(template.code)
  })

  it('creates an empty draft without requiring fields', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {})
    expect(doc.status).toBe('draft')
    expect(doc.formData).toEqual({})
  })

  it('saves an incomplete draft', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {})
    const updated = await service.updateDocumentData(doc.id, { nom: 'Doe' })
    expect(updated.status).toBe('draft')
    expect(updated.formData).toEqual({ nom: 'Doe' })
  })

  it('refuses to sign an incomplete draft', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {})
    await expect(service.signDocument(doc.id))
      .rejects.toThrow('Champs requis : Nom, âge, Motif(s)')
    const after = await service.getDocumentById(doc.id)
    expect(after?.status).toBe('draft')
    expect(after?.signedAt).toBeFalsy()
  })

  it('signs a complete draft', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Avis cardiologique',
    })
    const signed = await service.signDocument(doc.id)
    expect(signed.status).toBe('signed')
    expect(signed.signedAt).toBeTruthy()
  })

  it('validates the authoritative stored data inside the transaction before signing', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {})

    // Simulate a stale pre-read racing a concurrent update: the pre-read sees a
    // complete snapshot, but the row actually stored is still an empty draft.
    // The old read-then-write implementation validated the stale snapshot and
    // signed the incomplete row; the transaction must re-read and reject it.
    const staleSnapshot = {
      ...doc,
      formData: { nom: 'Doe', age: 45, motifs: 'Avis cardiologique' },
    }
    const getById = vi.spyOn(service, 'getDocumentById').mockResolvedValue(staleSnapshot)
    try {
      await expect(service.signDocument(doc.id))
        .rejects.toThrow('Champs requis : Nom, âge, Motif(s)')
    } finally {
      getById.mockRestore()
    }

    const after = await service.getDocumentById(doc.id)
    expect(after?.status).toBe('draft')
    expect(after?.signedAt).toBeFalsy()
  })

  it('locks a signed document: update-data, delete and re-sign are refused', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Avis cardiologique',
    })
    const updated = await service.updateDocumentData(doc.id, {
      nom: 'Doe', age: 45, motifs: 'Avis ophtalmologique',
    })
    expect(updated.formData.motifs).toBe('Avis ophtalmologique')

    const signed = await service.signDocument(doc.id)
    expect(signed.status).toBe('signed')
    expect(signed.signedAt).toBeTruthy()
    await expect(service.updateDocumentData(doc.id, { nom: 'X' }))
      .rejects.toThrow('document signé')
    await expect(service.deleteBlankForm(doc.id)).rejects.toThrow('document signé')
    await expect(service.signDocument(doc.id)).rejects.toThrow('déjà signé')
  })

  it('lists documents by patient with the template label and newest first', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Premier avis',
    })
    const docs = await service.listByPatient(patientId)
    expect(docs).toHaveLength(1)
    expect(docs[0].templateLabel).toBe(template.label)
  })

  it('enforces the signature lock in the write predicate, not only the pre-read', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Avis cardiologique',
    })

    // Flip the stored row to signed directly in SQL, bypassing signDocument().
    await service.db
      .updateTable('blank_form_documents')
      .set({ status: 'signed', signed_at: new Date().toISOString() } as any)
      .where('id', '=', doc.id)
      .execute()

    // Simulate a stale read racing the write: the pre-read still sees a draft.
    // If the guard lived only in the pre-read, one of these writes would mutate the row.
    const getById = vi.spyOn(service, 'getDocumentById').mockResolvedValue(doc)
    try {
      await expect(service.updateDocumentData(doc.id, {
        nom: 'Doe', age: 45, motifs: 'Avis ophtalmologique',
      })).rejects.toThrow('Impossible de modifier un document signé')
      await expect(service.signDocument(doc.id)).rejects.toThrow('Formulaire déjà signé')
      await expect(service.deleteBlankForm(doc.id)).rejects.toThrow('Impossible de supprimer un document signé')
    } finally {
      getById.mockRestore()
    }

    const after = await service.getDocumentById(doc.id)
    expect(after?.status).toBe('signed')
    expect(after?.formData.motifs).toBe('Avis cardiologique')
  })

  it('validateFormData treats false and empty arrays as empty but accepts zero', () => {
    const schema = { sections: [{ key: 's', fields: [
      { key: 'age', label: 'Age', type: 'number' as const, required: true },
      { key: 'consent', label: 'Consentement', type: 'checkbox' as const, required: true },
      { key: 'tags', label: 'Tags', type: 'checkbox' as const, required: true },
    ] }] }
    // 0 is a legitimate newborn age: an explicitly entered 0 counts as filled.
    expect(() => validateFormData(schema, { age: 0, consent: true, tags: ['a'] })).not.toThrow()
    expect(() => validateFormData(schema, { age: 45, consent: false, tags: ['a'] }))
      .toThrow('Champs requis : Consentement')
    expect(() => validateFormData(schema, { age: 45, consent: true, tags: [] }))
      .toThrow('Champs requis : Tags')
  })

  it('deduplicates repeated required labels', () => {
    const schema = { sections: [{ key: 's', fields: [
      { key: 'age', label: 'Age', type: 'number' as const, required: true },
      { key: 'ageSecond', label: 'Age', type: 'number' as const, required: true },
    ] }] }
    let message: string | null = null
    try {
      validateFormData(schema, {})
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toBe('Champs requis : Age')
  })
})
