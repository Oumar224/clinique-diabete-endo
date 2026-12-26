import type { OrdonnanceLibreRecord } from '@/composables/useOrdonnanceLibre'

export type OrdonnanceJourRow = OrdonnanceLibreRecord & {
  __dayRecords?: OrdonnanceLibreRecord[]
}

export interface OrdonnanceDayGroup {
  dayKey: string
  rows: OrdonnanceLibreRecord[]
  row: OrdonnanceJourRow
}

export interface OrdonnancePreviewPayload {
  ordonnanceItems: any[] | null
  prescriptionIds: number[]
  inlinePrescriptions: any[]
  consignes: string | null
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function parseOrdonnanceFormData(row: OrdonnanceLibreRecord): Record<string, any> | null {
  const raw: any = row?.form_data
  if (!raw) return null
  try {
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
    }
    return typeof raw === 'object' && !Array.isArray(raw) ? raw : null
  } catch {
    return null
  }
}

/** Clé calendaire locale 'YYYY-MM-DD' (ou 'unknown') d'une date de création. */
export function dayKeyOf(dateStr: string | null | undefined): string {
  if (!dateStr) return 'unknown'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 10) || 'unknown'
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

export function recordsOfDayRow(row: OrdonnanceJourRow): OrdonnanceLibreRecord[] {
  return Array.isArray(row?.__dayRecords) && row.__dayRecords.length > 0 ? row.__dayRecords : [row]
}

function combineConsignes(parts: string[]): string | null {
  if (parts.length === 0) return null
  return parts.length === 1 ? parts[0] : parts.join('<br>')
}

/**
 * Prépare les paramètres d'aperçu/PDF d'une ordonnance du jour à partir de tous
 * ses documents sources (Ordonnance Libre, groupes CRH/CRC, legacy inline/linkés).
 */
export function buildOrdonnancePreviewPayload(records: OrdonnanceLibreRecord[]): OrdonnancePreviewPayload {
  const items: any[] = []
  const inlinePrescriptions: any[] = []
  const linkedIds: number[] = []
  const consignesParts: string[] = []

  for (const record of records ?? []) {
    const fd = parseOrdonnanceFormData(record)
    if (!fd) continue
    if (fd.source === 'crh' && Array.isArray(fd.items)) {
      items.push(...clone(fd.items))
    } else if (Array.isArray(fd.ordonnanceSortie) && fd.ordonnanceSortie.length > 0) {
      items.push(...clone(fd.ordonnanceSortie))
    } else {
      if (Array.isArray(fd.linkedPrescriptionIds)) {
        for (const id of fd.linkedPrescriptionIds) {
          if (typeof id === 'number' && !linkedIds.includes(id)) linkedIds.push(id)
        }
      }
      if (Array.isArray(fd.inlinePrescriptions)) {
        inlinePrescriptions.push(...clone(fd.inlinePrescriptions))
      }
    }
    if (typeof fd.consignes === 'string' && fd.consignes.trim()) {
      consignesParts.push(fd.consignes)
    }
  }

  const consignes = combineConsignes(consignesParts)
  if (items.length > 0) {
    for (const rx of inlinePrescriptions) {
      items.push({ ...rx, categorie: rx?.categorie ?? 'medicament' })
    }
    return { ordonnanceItems: items, prescriptionIds: [], inlinePrescriptions: [], consignes }
  }

  return {
    ordonnanceItems: null,
    prescriptionIds: linkedIds,
    inlinePrescriptions,
    consignes,
  }
}

/**
 * Regroupe les ordonnances d'un patient par jour calendaire : une seule
 * « ordonnance du jour » par date. Les jours sans doublon gardent leur ligne
 * d'origine ; les doublons sont fusionnés (éléments + consignes).
 */
export function groupOrdonnancesByDay(records: OrdonnanceLibreRecord[]): OrdonnanceDayGroup[] {
  const groups = new Map<string, OrdonnanceLibreRecord[]>()
  for (const record of records ?? []) {
    const dayKey = dayKeyOf(record?.created_at)
    // Une date absente/invalide ne doit pas fusionner des documents distincts.
    const key = dayKey === 'unknown' ? 'unknown:' + String(record?.id ?? '') : dayKey
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(record)
  }

  const out: OrdonnanceDayGroup[] = []
  for (const [dayKey, groupRecords] of groups) {
    if (groupRecords.length === 1) {
      out.push({ dayKey, rows: groupRecords, row: groupRecords[0] })
      continue
    }

    const latest = groupRecords[0]
    const ordonnanceSortie: any[] = []
    const inlinePrescriptions: any[] = []
    const linkedIds: number[] = []
    const consignesParts: string[] = []

    for (const record of groupRecords) {
      const fd = parseOrdonnanceFormData(record)
      if (!fd) continue
      if (fd.source === 'crh' && Array.isArray(fd.items)) {
        ordonnanceSortie.push(...clone(fd.items))
      } else if (Array.isArray(fd.ordonnanceSortie) && fd.ordonnanceSortie.length > 0) {
        ordonnanceSortie.push(...clone(fd.ordonnanceSortie))
      } else {
        if (Array.isArray(fd.linkedPrescriptionIds)) {
          for (const id of fd.linkedPrescriptionIds) {
            if (typeof id === 'number' && !linkedIds.includes(id)) linkedIds.push(id)
          }
        }
        if (Array.isArray(fd.inlinePrescriptions)) {
          inlinePrescriptions.push(...clone(fd.inlinePrescriptions))
        }
      }
      if (typeof fd.consignes === 'string' && fd.consignes.trim()) {
        consignesParts.push(fd.consignes)
      }
    }

    const mergedFd: Record<string, any> = {}
    if (ordonnanceSortie.length > 0) mergedFd.ordonnanceSortie = ordonnanceSortie
    if (inlinePrescriptions.length > 0) mergedFd.inlinePrescriptions = inlinePrescriptions
    if (linkedIds.length > 0) mergedFd.linkedPrescriptionIds = linkedIds
    const consignes = combineConsignes(consignesParts)
    if (consignes) mergedFd.consignes = consignes

    const allSigned = groupRecords.every(r => r.status === 'signed')
    const row: OrdonnanceJourRow = {
      ...latest,
      title: 'Ordonnance du jour',
      form_data: JSON.stringify(mergedFd),
      status: allSigned ? 'signed' : 'draft',
      hasMedicamentLines: groupRecords.some(r => r.hasMedicamentLines === true),
      dejaTransferee: groupRecords.every(r => r.dejaTransferee === true),
      __dayRecords: groupRecords,
    }
    out.push({ dayKey, rows: groupRecords, row })
  }
  return out
}

