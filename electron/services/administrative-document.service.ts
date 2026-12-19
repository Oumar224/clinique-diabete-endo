import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import { type Kysely, sql } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { AdministrativeDocumentEntity } from '../entities/administrative-document.entity'
import { AdministrativeDocumentTypeEntity } from '../entities/administrative-document-type.entity'
import type {
  AdministrativeDocumentDTO,
  AdministrativeDocumentTypeDTO,
} from '../dto/administrative-document.dto'

/**
 * Tables administratives déclarées localement : elles ne font pas partie du
 * schéma `DB` central (pas de synchronisation Automerge). La projection permet
 * tout de même à Kysely de typer les requêtes sans `any`.
 */
interface AdministrativeDocumentsSchema {
  administrative_document_types: AdministrativeDocumentTypeEntity
  administrative_documents: AdministrativeDocumentEntity
}

export interface CreateAdministrativeDocumentParams {
  typeCode?: string | null
  subject: string
  bodyHtml: string
  createdBy?: string | null
}

export interface UpdateAdministrativeDocumentPatch {
  typeCode?: string | null
  subject?: string
  bodyHtml?: string
}

@singleton()
export class AdministrativeDocumentService {
  public db: Kysely<DB>

  constructor(@inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource) {
    this.db = datasource.getInstance()
  }

  /** Accès typé aux tables administratives (hors schéma `DB`). */
  private get adminDb(): Kysely<AdministrativeDocumentsSchema> {
    return this.db as unknown as Kysely<AdministrativeDocumentsSchema>
  }

  // ─── Types ──────────────────────────────────────────────────────

  async getTypes(): Promise<AdministrativeDocumentTypeDTO[]> {
    const rows = await this.adminDb
      .selectFrom('administrative_document_types')
      .selectAll()
      .orderBy('sort_order', 'asc')
      .orderBy('label', 'asc')
      .execute()
    return AdministrativeDocumentTypeEntity.toDtos(rows)
  }

  // ─── Documents ──────────────────────────────────────────────────

  async listDocuments(): Promise<AdministrativeDocumentDTO[]> {
    const rows = await this.adminDb
      .selectFrom('administrative_documents as d')
      .leftJoin('administrative_document_types as t', 't.code', 'd.type_code')
      .select([
        'd.id', 'd.document_number', 'd.type_code', 'd.subject', 'd.body_html',
        'd.status', 'd.signed_at', 'd.created_by', 'd.created_at', 'd.updated_at',
        't.label as type_label',
      ])
      .orderBy('d.created_at', 'desc')
      .execute()
    return AdministrativeDocumentEntity.toDtos(rows as AdministrativeDocumentEntity[])
  }

  async getDocumentById(id: string): Promise<AdministrativeDocumentDTO | null> {
    const row = await this.adminDb
      .selectFrom('administrative_documents as d')
      .leftJoin('administrative_document_types as t', 't.code', 'd.type_code')
      .select([
        'd.id', 'd.document_number', 'd.type_code', 'd.subject', 'd.body_html',
        'd.status', 'd.signed_at', 'd.created_by', 'd.created_at', 'd.updated_at',
        't.label as type_label',
      ])
      .where('d.id', '=', id)
      .executeTakeFirst()
    return row ? AdministrativeDocumentEntity.toDto(row as AdministrativeDocumentEntity) : null
  }

  async createDocument(params: CreateAdministrativeDocumentParams): Promise<AdministrativeDocumentDTO> {
    const subject = String(params.subject ?? '').trim()
    if (!subject) throw new Error('Le sujet du document est requis')
    const bodyHtml = String(params.bodyHtml ?? '').trim()
    const typeCode = params.typeCode == null || String(params.typeCode).trim() === ''
      ? null
      : String(params.typeCode).trim()
    if (typeCode) await this.assertTypeExists(typeCode)

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const documentNumber = await this.nextDocumentNumber()

    await this.adminDb.insertInto('administrative_documents').values({
      id,
      document_number: documentNumber,
      type_code: typeCode,
      subject,
      body_html: bodyHtml,
      status: 'draft',
      signed_at: null,
      created_by: params.createdBy == null ? null : String(params.createdBy),
      created_at: now,
      updated_at: now,
    }).execute()

    const created = await this.getDocumentById(id)
    if (!created) throw new Error('Document administratif introuvable après création')
    return created
  }

  async updateDocument(
    id: string,
    patch: UpdateAdministrativeDocumentPatch,
  ): Promise<AdministrativeDocumentDTO> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Document administratif introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de modifier un document signé')

    const values: {
      type_code?: string | null
      subject?: string
      body_html?: string
      updated_at: string
    } = { updated_at: new Date().toISOString() }

    if (patch.subject !== undefined) {
      const subject = String(patch.subject).trim()
      if (!subject) throw new Error('Le sujet du document est requis')
      values.subject = subject
    }
    if (patch.bodyHtml !== undefined) {
      values.body_html = String(patch.bodyHtml).trim()
    }
    if (patch.typeCode !== undefined) {
      const typeCode = patch.typeCode == null || String(patch.typeCode).trim() === ''
        ? null
        : String(patch.typeCode).trim()
      if (typeCode) await this.assertTypeExists(typeCode)
      values.type_code = typeCode
    }

    const result = await this.adminDb
      .updateTable('administrative_documents')
      .set(values)
      .where('id', '=', id)
      .where('status', '=', 'draft')
      .executeTakeFirst()
    if (!result || Number(result.numUpdatedRows) === 0) {
      throw new Error('Impossible de modifier un document signé')
    }

    const updated = await this.getDocumentById(id)
    if (!updated) throw new Error('Document administratif introuvable après mise à jour')
    return updated
  }

  async signDocument(id: string, _userId?: string | null): Promise<AdministrativeDocumentDTO> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Document administratif introuvable')
    if (doc.status === 'signed') throw new Error('Document administratif déjà signé')

    const now = new Date().toISOString()
    const result = await this.adminDb
      .updateTable('administrative_documents')
      .set({ status: 'signed', signed_at: now, updated_at: now })
      .where('id', '=', id)
      .where('status', '=', 'draft')
      .executeTakeFirst()
    if (!result || Number(result.numUpdatedRows) === 0) {
      throw new Error('Document administratif déjà signé')
    }

    const signed = await this.getDocumentById(id)
    if (!signed) throw new Error('Document administratif introuvable après signature')
    return signed
  }

  async deleteDocument(id: string): Promise<void> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Document administratif introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de supprimer un document signé')

    const result = await this.adminDb
      .deleteFrom('administrative_documents')
      .where('id', '=', id)
      .where('status', '=', 'draft')
      .executeTakeFirst()
    if (!result || Number(result.numDeletedRows) === 0) {
      throw new Error('Impossible de supprimer un document signé')
    }
  }

  // ─── Helpers ────────────────────────────────────────────────────

  private async assertTypeExists(typeCode: string): Promise<void> {
    const row = await this.adminDb
      .selectFrom('administrative_document_types')
      .select('code')
      .where('code', '=', typeCode)
      .executeTakeFirst()
    if (!row) throw new Error('Type de document administratif inconnu')
  }

  /** Numéro séquentiel par année : `DV-YYYY-NNNN`. */
  private async nextDocumentNumber(): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `DV-${year}-`
    const row = await this.adminDb
      .selectFrom('administrative_documents')
      .select(sql<number>`count(*)`.as('count'))
      .where('document_number', 'like', `${prefix}%`)
      .executeTakeFirst()
    const sequence = Number(row?.count ?? 0) + 1
    return `${prefix}${String(sequence).padStart(4, '0')}`
  }
}
