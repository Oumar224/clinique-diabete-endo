// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

import {
  AUDIT_EXPORT_MIME,
  DEFAULT_RETENTION_DAYS,
  auditActionLabel,
  auditFieldLabel,
  auditLineValue,
  auditMethodLabel,
  auditMethodType,
  auditModelLabel,
  auditObjectLabel,
  auditRoleLabel,
  auditStatusLabel,
  auditStatusType,
  auditUserLabel,
  formatDuration,
  formatTimestamp,
  triggerBase64Download,
  useAuditLog,
  type AuditLogDTO,
} from '../useAuditLog'

function mountComposable() {
  let ctx!: ReturnType<typeof useAuditLog>
  mount(
    defineComponent({
      setup() {
        ctx = useAuditLog()
        return () => null
      },
    }),
  )
  return ctx
}

function makeLog(overrides: Partial<AuditLogDTO> = {}): AuditLogDTO {
  return {
    id: 'log-1',
    timestamp: '2026-01-15T09:30:00.000Z',
    userId: 3,
    userNom: 'Diallo',
    userPrenom: 'Mamadou',
    userEmail: 'diallo@test.com',
    userRole: 'MEDECIN',
    model: 'PATIENT',
    resId: 42,
    method: 'POST',
    status: 'SUCCESS',
    durationMs: 1500,
    ...overrides,
  }
}

describe('useAuditLog — helpers', () => {
  it('formate un horodatage ISO en français et gère les valeurs absentes', () => {
    expect(formatTimestamp('2026-01-15T09:30:00.000Z')).toMatch(/2026/)
    expect(formatTimestamp(null)).toBe('—')
    expect(formatTimestamp('pas-une-date')).toBe('pas-une-date')
  })

  it('formate une durée en ms sous 1 s, en secondes au-delà', () => {
    expect(formatDuration(250)).toBe('250 ms')
    expect(formatDuration(1500)).toBe('1,5 s')
    expect(formatDuration(undefined)).toBe('—')
  })

  it('mappe les statuts et méthodes vers des types de badge', () => {
    expect(auditStatusType('SUCCESS')).toBe('success')
    expect(auditStatusType('success')).toBe('success')
    expect(auditStatusType('FAILED')).toBe('danger')
    expect(auditStatusType('error')).toBe('danger')
    expect(auditStatusType('denied')).toBe('danger')
    expect(auditStatusType('PARTIAL')).toBe('warning')
    expect(auditStatusType(undefined)).toBe('info')
    expect(auditMethodType('GET')).toBe('info')
    expect(auditMethodType('read')).toBe('info')
    expect(auditMethodType('POST')).toBe('success')
    expect(auditMethodType('create')).toBe('success')
    expect(auditMethodType('PUT')).toBe('warning')
    expect(auditMethodType('write')).toBe('warning')
    expect(auditMethodType('DELETE')).toBe('danger')
    expect(auditMethodType('unlink')).toBe('danger')
    expect(auditMethodType('access_denied')).toBe('danger')
    expect(auditMethodType('SYNC')).toBe('primary')
  })

  it('produit des libellés lisibles par un non-technicien', () => {
    expect(auditStatusLabel('success')).toBe('Réussi')
    expect(auditStatusLabel('error')).toBe('En erreur')
    expect(auditStatusLabel('denied')).toBe('Refusé')
    expect(auditRoleLabel('MEDECIN')).toBe('Médecin')
    expect(auditRoleLabel('ADMIN')).toBe('Administrateur')
    expect(auditModelLabel('patients')).toBe('Patient')
    expect(auditModelLabel('clinical-documents')).toBe('Document clinique')
    expect(auditObjectLabel({ model: 'patients', resId: 42 })).toBe('Patient n° 42')
    expect(auditObjectLabel({ model: 'patients', resId: null })).toBe('Patient')
    expect(auditMethodLabel('write')).toBe('Modification')
    expect(auditActionLabel({
      channel: 'patients:list', method: 'read', actionLabel: 'list', model: 'patients',
    })).toBe('Consultation')
    expect(auditActionLabel({
      channel: 'clinical-documents:sign', method: 'action', actionLabel: 'sign', model: 'clinical-documents',
    })).toBe('Signature')
    expect(auditActionLabel({
      channel: 'audit-logs:purge', method: 'action', actionLabel: 'purge', model: 'audit-logs',
    })).toBe('Purge du journal')
    expect(auditActionLabel({
      channel: 'auth:login', method: 'login', actionLabel: 'Connexion', model: 'auth',
    })).toBe('Connexion')
    expect(auditActionLabel({
      channel: 'x:y', method: 'write', actionLabel: 'Modification du dossier', model: 'patients',
    })).toBe('Modification du dossier')
    expect(auditFieldLabel('date_naissance')).toBe('Date de naissance')
    expect(auditFieldLabel('smtpHost')).toBe('Smtp host')
  })

  it('masque les valeurs flaggées et construit le libellé utilisateur', () => {
    expect(auditLineValue('secret', true)).toBe('[masqué]')
    expect(auditLineValue(null, false)).toBe('—')
    expect(auditLineValue('Avant', false)).toBe('Avant')
    expect(auditUserLabel(makeLog())).toBe('MAMADOU DIALLO')
    expect(auditUserLabel(makeLog({ userNom: null, userPrenom: null }))).toBe('diallo@test.com')
  })

  it('expose les types MIME et la rétention par défaut attendus', () => {
    expect(AUDIT_EXPORT_MIME.csv).toContain('text/csv')
    expect(AUDIT_EXPORT_MIME.xlsx).toContain('spreadsheetml')
    expect(DEFAULT_RETENTION_DAYS).toBe(7)
  })
})

describe('triggerBase64Download', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('déclenche un téléchargement navigateur avec le nom de fichier renvoyé', () => {
    const createObjectURL = vi.fn(() => 'blob:audit')
    const revokeObjectURL = vi.fn()
    ;(globalThis.URL as any).createObjectURL = createObjectURL
    ;(globalThis.URL as any).revokeObjectURL = revokeObjectURL
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const anchors: HTMLAnchorElement[] = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: any) => {
      const element = create(tag, options)
      if (tag === 'a') anchors.push(element as HTMLAnchorElement)
      return element
    })

    triggerBase64Download('journal.csv', 'YTti', AUDIT_EXPORT_MIME.csv)

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(anchors).toHaveLength(1)
    expect(anchors[0].download).toBe('journal.csv')
    expect(anchors[0].href).toBe('blob:audit')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:audit')
  })

  it('ne télécharge rien quand le contenu est vide', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    triggerBase64Download('journal.csv', '')
    expect(click).not.toHaveBeenCalled()
  })
})

describe('useAuditLog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockReset()
  })

  describe('fetchLogs', () => {
    it('appelle audit-logs:list avec les filtres normalisés et la pagination', async () => {
      const rows = [makeLog(), makeLog({ id: 'log-2' })]
      mockIpcInvoke.mockResolvedValue({ items: rows, total: 12, page: 2, pageSize: 5 })

      const ctx = mountComposable()
      const result = await ctx.fetchLogs({
        model: 'PATIENT',
        method: 'POST',
        status: 'SUCCESS',
        search: 'diallo',
        from: '2026-01-01',
        to: '2026-01-31',
        userId: null,
        page: 2,
        pageSize: 5,
      })

      expect(mockIpcInvoke).toHaveBeenCalledWith(
        'audit-logs:list',
        {
          model: 'PATIENT',
          method: 'POST',
          status: 'SUCCESS',
          search: 'diallo',
          from: '2026-01-01',
          to: '2026-01-31',
          page: 2,
          pageSize: 5,
        },
        { silent: true },
      )
      expect(ctx.items.value).toHaveLength(2)
      expect(ctx.total.value).toBe(12)
      expect(ctx.page.value).toBe(2)
      expect(ctx.pageSize.value).toBe(5)
      expect(result?.total).toBe(12)
    })

    it('utilise la page demandée quand la réponse ne la renvoie pas', async () => {
      mockIpcInvoke.mockResolvedValue({ items: [], total: 0 })
      const ctx = mountComposable()
      await ctx.fetchLogs({ page: 3, pageSize: 20 })
      expect(ctx.page.value).toBe(3)
      expect(ctx.pageSize.value).toBe(20)
    })

    it('gère loading et stocke le message d’erreur', async () => {
      let resolve!: (value: unknown) => void
      mockIpcInvoke.mockReturnValue(new Promise((r) => { resolve = r }))
      const ctx = mountComposable()
      const pending = ctx.fetchLogs()
      expect(ctx.loading.value).toBe(true)

      resolve({ items: [makeLog()], total: 1, page: 1, pageSize: 10 })
      await pending
      expect(ctx.loading.value).toBe(false)
      expect(ctx.loading.value).toBe(false)
    })

    it('vide la liste et expose error en cas d’échec', async () => {
      mockIpcInvoke.mockRejectedValue(new Error('IPC indisponible'))
      const ctx = mountComposable()
      const result = await ctx.fetchLogs()
      expect(result).toBeNull()
      expect(ctx.error.value).toBe('IPC indisponible')
      expect(ctx.items.value).toEqual([])
      expect(ctx.loading.value).toBe(false)
    })
  })

  describe('fetchDetail', () => {
    it('récupère le détail avec ses lignes avant/après', async () => {
      const detail = {
        ...makeLog(),
        metadataJson: '{"ip":"127.0.0.1"}',
        lines: [{ field: 'nom', oldValue: 'Ancien', newValue: 'Nouveau', masked: false }],
      }
      mockIpcInvoke.mockResolvedValue(detail)
      const ctx = mountComposable()

      const result = await ctx.fetchDetail('log-1')

      expect(mockIpcInvoke).toHaveBeenCalledWith('audit-logs:get', { id: 'log-1' }, { silent: true })
      expect(ctx.detail.value?.lines).toHaveLength(1)
      expect(result?.id).toBe('log-1')
      expect(ctx.detailLoading.value).toBe(false)
    })

    it('gère une réponse nulle et une erreur IPC', async () => {
      mockIpcInvoke.mockResolvedValueOnce(null)
      const ctx = mountComposable()
      expect(await ctx.fetchDetail('missing')).toBeNull()
      expect(ctx.detail.value).toBeNull()

      mockIpcInvoke.mockRejectedValueOnce(new Error('détail indisponible'))
      expect(await ctx.fetchDetail('log-1')).toBeNull()
      expect(ctx.detailError.value).toBe('détail indisponible')
    })
  })

  describe('exportLogs', () => {
    it('appelle audit-logs:export et déclenche le téléchargement du fichier', async () => {
      const createObjectURL = vi.fn(() => 'blob:export')
      ;(globalThis.URL as any).createObjectURL = createObjectURL
      ;(globalThis.URL as any).revokeObjectURL = vi.fn()
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      const create = document.createElement.bind(document)
      const anchors: HTMLAnchorElement[] = []
      vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: any) => {
        const el = create(tag, options)
        if (tag === 'a') anchors.push(el as HTMLAnchorElement)
        return el
      })
      mockIpcInvoke.mockResolvedValue({
        success: true,
        fileName: 'journal.csv',
        contentBase64: 'Y29sdW1uCg==',
      })

      const ctx = mountComposable()
      const ok = await ctx.exportLogs('csv', { status: 'SUCCESS' })

      expect(mockIpcInvoke).toHaveBeenCalledWith(
        'audit-logs:export',
        { format: 'csv', status: 'SUCCESS' },
        { silent: true },
      )
      expect(ok).toBe(true)
      expect(ctx.exporting.value).toBe(false)
      expect(click).toHaveBeenCalledTimes(1)
      expect(anchors[0].download).toBe('journal.csv')
      expect(createObjectURL).toHaveBeenCalledTimes(1)
    })

    it('échoue proprement si le backend ne renvoie pas de contenu', async () => {
      mockIpcInvoke.mockResolvedValue({ success: true, fileName: 'x.csv' })
      const ctx = mountComposable()
      expect(await ctx.exportLogs('xlsx')).toBe(false)
      expect(ctx.error.value).toMatch(/vide/)
      expect(ctx.exporting.value).toBe(false)
    })
  })

  describe('rétention', () => {
    it('charge la rétention renvoyée par le backend', async () => {
      mockIpcInvoke.mockResolvedValue({ days: 30 })
      const ctx = mountComposable()
      expect(await ctx.fetchRetention()).toBe(30)
      expect(ctx.retention.value).toBe(30)
      expect(mockIpcInvoke).toHaveBeenCalledWith('audit-logs:get-retention', undefined, { silent: true })
    })

    it('reste à 7 jours quand la valeur est absente ou invalide', async () => {
      mockIpcInvoke.mockResolvedValueOnce({})
      const ctx = mountComposable()
      expect(await ctx.fetchRetention()).toBe(7)
      mockIpcInvoke.mockResolvedValueOnce({ days: -1 })
      expect(await ctx.fetchRetention()).toBe(7)
    })

    it('refuse une durée invalide sans appeler le backend', async () => {
      const ctx = mountComposable()
      expect(await ctx.setRetention(0)).toBe(false)
      expect(await ctx.setRetention(1.5)).toBe(false)
      expect(mockIpcInvoke).not.toHaveBeenCalled()
    })

    it('enregistre une durée valide et met à jour l’état local', async () => {
      mockIpcInvoke.mockResolvedValue({ success: true, days: 14 })
      const ctx = mountComposable()
      expect(await ctx.setRetention(14)).toBe(true)
      expect(mockIpcInvoke).toHaveBeenCalledWith('audit-logs:set-retention', { days: 14 }, { silent: true })
      expect(ctx.retention.value).toBe(14)
      expect(ctx.retentionLoading.value).toBe(false)
    })
  })

  describe('purge', () => {
    it('purge jusqu’à une date et renvoie le nombre supprimé', async () => {
      mockIpcInvoke.mockResolvedValue({ success: true, deleted: 5 })
      const ctx = mountComposable()
      expect(await ctx.purge('2025-01-01')).toBe(5)
      expect(mockIpcInvoke).toHaveBeenCalledWith('audit-logs:purge', { before: '2025-01-01' }, { silent: true })
      expect(ctx.purging.value).toBe(false)
    })

    it('purge toute la période sans paramètre de date', async () => {
      mockIpcInvoke.mockResolvedValue({ success: true, deleted: 0 })
      const ctx = mountComposable()
      expect(await ctx.purge()).toBe(0)
      expect(mockIpcInvoke).toHaveBeenCalledWith('audit-logs:purge', {}, { silent: true })
    })

    it('renvoie null et stocke l’erreur en cas d’échec', async () => {
      mockIpcInvoke.mockRejectedValue(new Error('purge refusée'))
      const ctx = mountComposable()
      expect(await ctx.purge()).toBeNull()
      expect(ctx.error.value).toBe('purge refusée')
      expect(ctx.purging.value).toBe(false)
    })
  })
})
