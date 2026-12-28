import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { ExamRequestService } from '../services/exam-request.service'
import { ExamRequestEntity } from '../entities/exam-request.entity'
import { ExamRequestAttachmentEntity } from '../entities/exam-request-attachment.entity'
import { EXAM_REQUEST_ROLES } from '../utils/authorization'
import type { ExamRequestDto } from '../dto/exam-request.dto'
import type { CreateExamRequestAttachmentDto } from '../dto/exam-request-attachment.dto'

export function registerExamRequestHandlers() {
  createHandler('exam-request:list', async ({ patientId }: { patientId: number }) => {
    if (!patientId) throw new Error('patientId requis')
    const entities = await container.resolve(ExamRequestService).listByPatient(patientId)
    return ExamRequestEntity.toDtos(entities)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request:get', async ({ id }: { id: number }) => {
    if (!id) throw new Error('id requis')
    const entity = await container.resolve(ExamRequestService).getById(id)
    return entity ? ExamRequestEntity.toDto(entity) : null
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request:create', async (dto: ExamRequestDto, actor) => {
    if (!dto.prescripteurId && actor?.userId) dto.prescripteurId = actor.userId
    if (!dto.createdBy && actor?.userId) dto.createdBy = actor.userId
    const entity = ExamRequestEntity.fromDto(dto)
    const created = await container.resolve(ExamRequestService).create(entity)
    return ExamRequestEntity.toDto(created)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request:update', async (dto: ExamRequestDto, actor) => {
    const entity = ExamRequestEntity.fromDto(dto)
    if (dto.statut === 'realise' && entity.realized_by == null && actor?.userId) {
      const previous = dto.id != null ? await container.resolve(ExamRequestService).getById(dto.id) : null
      if (!previous?.realized_by) entity.realized_by = actor.userId
    }
    const updated = await container.resolve(ExamRequestService).update(entity)
    return ExamRequestEntity.toDto(updated)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request:list-by-date', async ({ patientId, date }: { patientId: number; date: string }) => {
    if (!patientId) throw new Error('patientId requis')
    if (!date) throw new Error('date requise')
    const entities = await container.resolve(ExamRequestService).listByDate(patientId, date)
    return ExamRequestEntity.toDtos(entities)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request:delete', async ({ id }: { id: number }) => {
    if (!id) throw new Error('id requis')
    await container.resolve(ExamRequestService).delete(id)
    return { success: true }
  }, { roles: EXAM_REQUEST_ROLES })

  // ─── Mark an exam request as realized (+ store result) ──────────
  createHandler('exam-request:realize', async (params: {
    id: number
    resultat?: string | null
    realizedBy?: number
  }, actor) => {
    if (!params.id) throw new Error('id requis')
    const entity = new ExamRequestEntity()
    entity.id = params.id
    entity.resultat = params.resultat ?? undefined
    entity.realized_by = actor?.userId ?? params.realizedBy
    const updated = await container.resolve(ExamRequestService).realize(entity)
    return ExamRequestEntity.toDto(updated)
  }, { roles: EXAM_REQUEST_ROLES })

  // ─── Attachments ────────────────────────────────────────────────
  createHandler('exam-request-attachments:list', async ({ examRequestId }: { examRequestId: number }) => {
    if (!examRequestId) throw new Error('examRequestId requis')
    const entities = await container.resolve(ExamRequestService).listAttachments(examRequestId)
    return ExamRequestAttachmentEntity.toDtos(entities)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request-attachments:create', async (dto: CreateExamRequestAttachmentDto) => {
    const created = await container.resolve(ExamRequestService).createAttachment(dto)
    return ExamRequestAttachmentEntity.toDtoWithData(created)
  }, { roles: EXAM_REQUEST_ROLES })

  createHandler('exam-request-attachments:delete', async ({ id }: { id: number }) => {
    if (!id) throw new Error('id requis')
    await container.resolve(ExamRequestService).deleteAttachment(id)
    return { success: true }
  }, { roles: EXAM_REQUEST_ROLES })
}
