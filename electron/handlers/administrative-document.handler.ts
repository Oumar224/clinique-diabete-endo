import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { AdministrativeDocumentService } from '../services/administrative-document.service'
import { ExportService } from '../services/export.service'
import type { AppRole } from '../utils/authorization'
import type {
  CreateAdministrativeDocumentParams,
  UpdateAdministrativeDocumentPatch,
} from '../services/administrative-document.service'

/** Documents administratifs : lecture et écriture pour le secrétariat, les médecins et l'admin. */
const ADMINISTRATIVE_DOCUMENT_ROLES: readonly AppRole[] = ['ADMIN', 'SECRETAIRE', 'MEDECIN']

export function registerAdministrativeDocumentHandlers(): void {
  const service = () => container.resolve(AdministrativeDocumentService)
  const exporter = () => container.resolve(ExportService)

  createHandler('administrative-documents:list-types', async () =>
    service().getTypes(), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:list', async () =>
    service().listDocuments(), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:get', async ({ id }: { id: string }) =>
    service().getDocumentById(id), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:create', async (params: CreateAdministrativeDocumentParams) =>
    service().createDocument({
      typeCode: params?.typeCode ?? null,
      subject: String(params?.subject ?? ''),
      bodyHtml: String(params?.bodyHtml ?? ''),
      createdBy: params?.createdBy ?? null,
    }), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:update', async ({ id, ...patch }: {
    id: string
  } & UpdateAdministrativeDocumentPatch) =>
    service().updateDocument(id, patch), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:sign', async ({ id, userId }: {
    id: string
    userId?: string | null
  }) => service().signDocument(id, userId ?? null), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:delete', async ({ id }: { id: string }) => {
    await service().deleteDocument(id)
    return { success: true }
  }, { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:preview', async ({ docId }: { docId: string }) =>
    exporter().previewAdministrativeDocumentHtml(docId), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })

  createHandler('administrative-documents:export-pdf', async ({ docId }: { docId: string }) =>
    exporter().exportAdministrativeDocumentPdf(docId), { roles: ADMINISTRATIVE_DOCUMENT_ROLES })
}
