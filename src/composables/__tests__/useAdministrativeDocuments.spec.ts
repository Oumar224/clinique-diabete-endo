// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))

import { useAdministrativeDocuments } from '../useAdministrativeDocuments'
import { ElMessage as mockElMessage } from 'element-plus'

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    documentNumber: 'DV-0001',
    typeCode: 'attestation',
    typeLabel: 'Attestation',
    subject: 'Attestation de suivi',
    bodyHtml: '<p>Bonjour</p>',
    status: 'draft',
    signedAt: null,
    createdBy: 'user-1',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  } as any
}

describe('useAdministrativeDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockReset()
  })

  it('fetches types and documents with the exact channels', async () => {
    mockIpcInvoke
      .mockResolvedValueOnce([{ id: 't1', code: 'attestation', label: 'Attestation', active: true, sortOrder: 1 }])
      .mockResolvedValueOnce([makeDoc()])
    const c = useAdministrativeDocuments()

    const pTypes = c.fetchTypes()
    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:list-types', undefined, { silent: true })
    const pDocs = c.fetchDocuments()
    expect(c.loading.value).toBe(true)
    await Promise.all([pTypes, pDocs])

    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:list', undefined, { silent: true })
    expect(c.types.value).toHaveLength(1)
    expect(c.documents.value).toHaveLength(1)
    expect(c.loading.value).toBe(false)
  })

  it('wraps every action with its channel and params', async () => {
    mockIpcInvoke.mockResolvedValue(makeDoc())
    const c = useAdministrativeDocuments()

    await c.getDocument('doc-1')
    await c.createDocument({ typeCode: 'attestation', subject: 'Attestation', bodyHtml: '<p>x</p>' })
    await c.updateDocument('doc-1', { subject: 'Modifié' })
    await c.signDocument('doc-1', 'user-1')
    await c.preview('doc-1')
    await c.downloadPdf('doc-1')
    await c.deleteDocument('doc-2')

    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:get', { id: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'administrative-documents:create',
      { typeCode: 'attestation', subject: 'Attestation', bodyHtml: '<p>x</p>' },
      { silent: true },
    )
    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'administrative-documents:update',
      { id: 'doc-1', subject: 'Modifié' },
      { silent: true },
    )
    expect(mockIpcInvoke).toHaveBeenCalledWith(
      'administrative-documents:sign',
      { id: 'doc-1', userId: 'user-1' },
      { silent: true },
    )
    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:preview', { docId: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:export-pdf', { docId: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('administrative-documents:delete', { id: 'doc-2' }, { silent: true })
  })

  it('keeps documents and selection in sync after create, update, sign and delete', async () => {
    mockIpcInvoke.mockResolvedValue(makeDoc())
    const c = useAdministrativeDocuments()
    mockIpcInvoke.mockResolvedValueOnce(makeDoc({ id: 'new-doc', status: 'draft' }))
    await c.createDocument({ subject: 'Nouveau', bodyHtml: '' })
    expect(c.documents.value).toHaveLength(1)
    expect(c.selectedDocument.value?.id).toBe('new-doc')

    mockIpcInvoke.mockResolvedValueOnce(makeDoc({ id: 'new-doc', subject: 'Modifié' }))
    await c.updateDocument('new-doc', { subject: 'Modifié' })
    expect(c.documents.value[0].subject).toBe('Modifié')
    expect(c.selectedDocument.value?.subject).toBe('Modifié')

    mockIpcInvoke.mockResolvedValueOnce(makeDoc({ id: 'new-doc', status: 'signed' }))
    await c.signDocument('new-doc')
    expect(c.documents.value[0].status).toBe('signed')
    expect(c.selectedDocument.value?.status).toBe('signed')

    mockIpcInvoke.mockResolvedValueOnce(undefined)
    expect(await c.deleteDocument('new-doc')).toBe(true)
    expect(c.documents.value).toHaveLength(0)
    expect(c.selectedDocument.value).toBeNull()
  })

  it('sets the error state and shows a toast when an action fails', async () => {
    mockIpcInvoke.mockRejectedValue(new Error('backend indisponible'))
    const c = useAdministrativeDocuments()
    expect(await c.deleteDocument('doc-1')).toBe(false)
    expect(c.error.value).toBe('backend indisponible')
    expect(mockElMessage.error).toHaveBeenCalledWith(
      expect.stringContaining('Erreur lors de la suppression: backend indisponible'),
    )
  })
})
