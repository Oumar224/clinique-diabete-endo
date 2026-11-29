import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import type { Kysely } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { BlankFormDocumentEntity } from '../entities/blank-form-document.entity'
import { BlankFormTemplateEntity } from '../entities/blank-form-template.entity'
import type {
  BlankFormCategory,
  BlankFormDocumentDto,
  BlankFormTemplateDto,
  CreateBlankFormTemplateDto,
  FormSchema,
  UpdateBlankFormTemplateDto,
} from '../dto/blank-form.dto'

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' || value === false ||
    (Array.isArray(value) && value.length === 0)
}

export function validateFormData(schema: FormSchema, data: Record<string, unknown>): void {
  const missing = [...new Set(schema.sections
    .flatMap((section) => section.fields)
    .filter((field) => field.required && isEmpty(data[field.key]))
    .map((field) => field.label))]
  if (missing.length > 0) {
    throw new Error(`Champs requis : ${missing.join(', ')}`)
  }
}

@singleton()
export class BlankFormService {
  public db: Kysely<DB>

  constructor(@inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource) {
    this.db = datasource.getInstance()
  }

  // ─── Templates ──────────────────────────────────────────────────

  async listTemplates(category?: BlankFormCategory): Promise<BlankFormTemplateDto[]> {
    let query = this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .where('active', '=', 1)
    if (category) query = query.where('category', '=', category)
    const rows = await query.orderBy('label', 'asc').execute()
    return BlankFormTemplateEntity.toDtos(rows as any[])
  }

  async listAllTemplates(): Promise<BlankFormTemplateDto[]> {
    const rows = await this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .orderBy('category', 'asc')
      .orderBy('label', 'asc')
      .execute()
    return BlankFormTemplateEntity.toDtos(rows as any[])
  }

  async getTemplate(id: string): Promise<BlankFormTemplateDto | null> {
    const row = await this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()
    return row ? BlankFormTemplateEntity.toDto(row as any) : null
  }

  async createTemplate(dto: CreateBlankFormTemplateDto): Promise<BlankFormTemplateDto> {
    const existing = await this.db
      .selectFrom('blank_form_templates')
      .select('id')
      .where('code', '=', dto.code)
      .executeTakeFirst()
    if (existing) throw new Error('Code déjà utilisé')
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    await this.db.insertInto('blank_form_templates').values({
      id,
      code: dto.code,
      label: dto.label,
      description: dto.description ?? null,
      category: dto.category,
      form_schema: JSON.stringify(dto.formSchema),
      active: dto.active === false ? 0 : 1,
      created_at: now,
      updated_at: now,
    } as any).execute()
    return (await this.getTemplate(id))!
  }

  async updateTemplate(dto: UpdateBlankFormTemplateDto): Promise<BlankFormTemplateDto> {
    const current = await this.getTemplate(dto.id)
    if (!current) throw new Error('Modèle introuvable')
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (dto.label !== undefined) patch.label = dto.label
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.category !== undefined) patch.category = dto.category
    if (dto.formSchema !== undefined) patch.form_schema = JSON.stringify(dto.formSchema)
    if (dto.active !== undefined) patch.active = dto.active ? 1 : 0
    await this.db
      .updateTable('blank_form_templates')
      .set(patch as any)
      .where('id', '=', dto.id)
      .execute()
    return (await this.getTemplate(dto.id))!
  }

  async deleteTemplate(id: string): Promise<void> {
    const used = await this.db
      .selectFrom('blank_form_documents')
      .select('id')
      .where('template_id', '=', id)
      .executeTakeFirst()
    if (used) throw new Error('Modèle utilisé par des formulaires — le désactiver plutôt que le supprimer')
    await this.db.deleteFrom('blank_form_templates').where('id', '=', id).execute()
  }

  // ─── Documents ──────────────────────────────────────────────────

  async getDocumentById(id: string): Promise<BlankFormDocumentDto | null> {
    const row = await this.db
      .selectFrom('blank_form_documents as d')
      .innerJoin('blank_form_templates as t', 't.id', 'd.template_id')
      .select([
        'd.id', 'd.patient_id', 'd.template_id', 'd.form_data', 'd.status',
        'd.signed_at', 'd.created_at', 'd.updated_at',
        't.label as template_label', 't.code as template_code',
      ])
      .where('d.id', '=', id)
      .executeTakeFirst()
    return row ? BlankFormDocumentEntity.toDto(row as any) : null
  }

  async listByPatient(patientId: string): Promise<BlankFormDocumentDto[]> {
    const rows = await this.db
      .selectFrom('blank_form_documents as d')
      .innerJoin('blank_form_templates as t', 't.id', 'd.template_id')
      .select([
        'd.id', 'd.patient_id', 'd.template_id', 'd.form_data', 'd.status',
        'd.signed_at', 'd.created_at', 'd.updated_at',
        't.label as template_label', 't.code as template_code',
      ])
      .where('d.patient_id', '=', String(patientId))
      .orderBy('d.created_at', 'desc')
      .execute()
    return BlankFormDocumentEntity.toDtos(rows as any[])
  }

  async createBlankForm(
    patientId: string,
    templateId: string,
    formData: Record<string, unknown> = {},
  ): Promise<BlankFormDocumentDto> {
    const template = await this.getTemplate(templateId)
    if (!template) throw new Error('Modèle introuvable')
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    await this.db.insertInto('blank_form_documents').values({
      id,
      patient_id: String(patientId),
      template_id: templateId,
      form_data: JSON.stringify(formData),
      status: 'draft',
      signed_at: null,
      created_at: now,
      updated_at: now,
    } as any).execute()
    const created = await this.getDocumentById(id)
    if (!created) throw new Error('Formulaire introuvable après création')
    return created
  }

  async updateDocumentData(
    id: string,
    formData: Record<string, unknown>,
  ): Promise<BlankFormDocumentDto> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de modifier un document signé')
    const result = await this.db
      .updateTable('blank_form_documents')
      .set({
        form_data: JSON.stringify(formData),
        updated_at: new Date().toISOString(),
      } as any)
      .where('id', '=', id)
      .where('status', '=', 'draft')
      .executeTakeFirst()
    if (!result || Number(result.numUpdatedRows) === 0) {
      throw new Error('Impossible de modifier un document signé')
    }
    const updated = await this.getDocumentById(id)
    if (!updated) throw new Error('Formulaire introuvable après mise à jour')
    return updated
  }

  async signDocument(id: string): Promise<BlankFormDocumentDto> {
    // Fast-fail on an obviously signed/missing document before opening a transaction.
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Formulaire déjà signé')

    const now = new Date().toISOString()
    return this.db.transaction().execute(async (trx) => {
      // Authoritative re-read inside the transaction: validate exactly the data
      // that is about to be signed, so a concurrent update cannot swap in an
      // incomplete snapshot between validation and the write.
      const row = await trx
        .selectFrom('blank_form_documents')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst()
      if (!row) throw new Error('Formulaire introuvable')
      if (row.status !== 'draft') throw new Error('Formulaire déjà signé')

      const templateRow = await trx
        .selectFrom('blank_form_templates')
        .selectAll()
        .where('id', '=', row.template_id)
        .executeTakeFirst()
      if (!templateRow) throw new Error('Modèle introuvable')
      const template = BlankFormTemplateEntity.toDto(templateRow as any)
      const current = BlankFormDocumentEntity.toDto(row as any)
      validateFormData(template.formSchema, current.formData)

      const result = await trx
        .updateTable('blank_form_documents')
        .set({ status: 'signed', signed_at: now, updated_at: now } as any)
        .where('id', '=', id)
        .where('status', '=', 'draft')
        .executeTakeFirst()
      if (!result || Number(result.numUpdatedRows) === 0) throw new Error('Formulaire déjà signé')

      return {
        ...current,
        status: 'signed' as const,
        signedAt: now,
        updatedAt: now,
        templateLabel: template.label,
        templateCode: template.code,
      }
    })
  }

  async deleteBlankForm(id: string): Promise<void> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de supprimer un document signé')
    const result = await this.db
      .deleteFrom('blank_form_documents')
      .where('id', '=', id)
      .where('status', '=', 'draft')
      .executeTakeFirst()
    if (!result || Number(result.numDeletedRows) === 0) {
      throw new Error('Impossible de supprimer un document signé')
    }
  }
}
