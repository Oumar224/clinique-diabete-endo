import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { BlankFormService } from '../services/blank-form.service'
import { ExportService } from '../services/export.service'
import {
  BLANK_FORM_READ_ROLES,
  BLANK_FORM_WRITE_ROLES,
} from '../utils/authorization'
import type {
  CreateBlankFormTemplateDto,
  UpdateBlankFormTemplateDto,
} from '../dto/blank-form.dto'

export function registerBlankFormHandlers(): void {
  const service = () => container.resolve(BlankFormService)
  const exporter = () => container.resolve(ExportService)

  createHandler('blank-forms:list-templates', async ({ category }: { category?: any } = {}) =>
    service().listTemplates(category), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:list-all-templates', async () =>
    service().listAllTemplates(), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:create-template', async (dto: CreateBlankFormTemplateDto) =>
    service().createTemplate(dto), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:update-template', async (dto: UpdateBlankFormTemplateDto) =>
    service().updateTemplate(dto), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:delete-template', async ({ id }: { id: string }) => {
    await service().deleteTemplate(id)
    return { success: true }
  }, { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:list-by-patient', async ({ patientId }: { patientId: string | number }) =>
    service().listByPatient(String(patientId)), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:create', async (params: {
    patientId: string | number; templateId: string; formData?: Record<string, unknown>
  }) => service().createBlankForm(String(params.patientId), params.templateId, params.formData ?? {}),
  { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:update-data', async ({ id, formData }: {
    id: string; formData: Record<string, unknown>
  }) => service().updateDocumentData(id, formData), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:sign', async ({ id }: { id: string }) =>
    service().signDocument(id), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:delete', async ({ id }: { id: string }) => {
    await service().deleteBlankForm(id)
    return { success: true }
  }, { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:preview', async ({ docId }: { docId: string }) =>
    exporter().previewBlankFormHtml(docId), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:export-pdf', async ({ docId }: { docId: string }) =>
    exporter().exportBlankFormPdf(docId), { roles: BLANK_FORM_READ_ROLES })
}
