// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))

import { useBlankForms } from '../useBlankForms'
import { ElMessage as mockElMessage } from 'element-plus'

describe('useBlankForms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockReset()
  })

  it('fetches active templates with the exact channel and sets loading', async () => {
    mockIpcInvoke.mockResolvedValue([{ id: 'tpl-1', code: 'fiche-pratique-hdj' }])
    const { templates, loading, fetchTemplates } = useBlankForms()
    const promise = fetchTemplates()
    expect(loading.value).toBe(true)
    await promise
    expect(loading.value).toBe(false)
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:list-templates', undefined, { silent: true })
    expect(templates.value).toHaveLength(1)
  })

  it('wraps every IPC method with its channel and params', async () => {
    mockIpcInvoke.mockResolvedValue({ id: 'doc-1' })
    const c = useBlankForms()
    await c.fetchByPatient(7)
    await c.createBlankForm(7, 'tpl-1', { nom: 'Doe' })
    await c.updateFormData('doc-1', { nom: 'Doe' })
    await c.signBlankForm('doc-1')
    await c.deleteBlankForm('doc-1')
    await c.preview('doc-1')
    await c.downloadPdf('doc-1')
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:list-by-patient', { patientId: 7 }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:create', { patientId: 7, templateId: 'tpl-1', formData: { nom: 'Doe' } }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:update-data', { id: 'doc-1', formData: { nom: 'Doe' } }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:sign', { id: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:delete', { id: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:preview', { docId: 'doc-1' }, { silent: true })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:export-pdf', { docId: 'doc-1' }, { silent: true })
  })

  it('keeps the document in state but surfaces errors when update is refused on a signed form', async () => {
    mockIpcInvoke.mockRejectedValue(new Error('Impossible de modifier un document signé'))
    const { documents, error, updateFormData } = useBlankForms()
    documents.value = [{ id: 'doc-1', status: 'signed', formData: {} } as any]
    const ok = await updateFormData('doc-1', { nom: 'X' })
    await nextTick()
    expect(ok).toBe(false)
    expect(error.value).toBe('Impossible de modifier un document signé')
    expect(documents.value[0].formData).toEqual({})
    expect(mockElMessage.error).toHaveBeenCalled()
  })

  it('exposes a loading ref for preview and download', async () => {
    mockIpcInvoke.mockResolvedValue('<html></html>')
    const { preview, previewing } = useBlankForms()
    const promise = preview('doc-1')
    expect(previewing.value).toBe(true)
    await promise
    expect(previewing.value).toBe(false)
  })
})
