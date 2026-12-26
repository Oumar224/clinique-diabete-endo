import { describe, it, expect } from 'vitest'
import {
  buildOrdonnancePreviewPayload,
  dayKeyOf,
  groupOrdonnancesByDay,
  parseOrdonnanceFormData,
  recordsOfDayRow,
} from '../ordonnance-jour'
import type { OrdonnanceLibreRecord } from '@/composables/useOrdonnanceLibre'

function rec(overrides: Partial<OrdonnanceLibreRecord> = {}): OrdonnanceLibreRecord {
  return {
    id: 1,
    contact_id: 'c1',
    document_type_id: 'dt1',
    title: 'Ordonnance Libre',
    status: 'draft',
    form_data: JSON.stringify({}),
    created_at: '2026-12-26T09:00:00.000Z',
    updated_at: null,
    ...overrides,
  }
}

describe('ordonnance-jour', () => {
  it('calcule la clé de jour locale et parse form_data', () => {
    expect(dayKeyOf('2026-12-26T09:00:00.000Z')).toMatch(/^2026-12-2[56]$/)
    expect(dayKeyOf(null)).toBe('unknown')
    expect(parseOrdonnanceFormData(rec({ form_data: '{bad' }))).toBeNull()
    expect(parseOrdonnanceFormData(rec({ form_data: null }))).toBeNull()
  })

  it('regroupe les ordonnances d’un même jour en une seule ordonnance du jour fusionnée', () => {
    const a = rec({
      id: 10,
      created_at: '2026-12-26T08:00:00.000Z',
      form_data: JSON.stringify({ ordonnanceSortie: [{ categorie: 'medicament', medicament: 'Metformine' }], consignes: '<p>À jeun</p>' }),
    })
    const b = rec({
      id: 11,
      created_at: '2026-12-26T10:00:00.000Z',
      form_data: JSON.stringify({ source: 'crh', items: [{ categorie: 'soins', medicament: 'Pansement' }] }),
    })
    const c = rec({
      id: 12,
      created_at: '2026-12-25T10:00:00.000Z',
      form_data: JSON.stringify({ inlinePrescriptions: [{ medicament: 'Amlodipine' }] }),
    })
    const groups = groupOrdonnancesByDay([b, a, c])
    expect(groups).toHaveLength(2)
    const dayGroup = groups.find(g => g.rows.length === 2)!
    expect(dayGroup.row.id).toBe(11)
    expect(dayGroup.row.title).toBe('Ordonnance du jour')
    expect(dayGroup.row.__dayRecords?.map(r => r.id)).toEqual([11, 10])
    expect(recordsOfDayRow(dayGroup.row).map(r => r.id)).toEqual([11, 10])
    const mergedFd = JSON.parse(String(dayGroup.row.form_data))
    expect(mergedFd.ordonnanceSortie).toHaveLength(2)
    expect(mergedFd.consignes).toBe('<p>À jeun</p>')
    const solo = groups.find(g => g.rows.length === 1)!
    expect(solo.row).toBe(c)
    expect(recordsOfDayRow(solo.row)).toEqual([c])
  })

  it('fusionne les éléments et consignes des documents du jour pour l’aperçu/PDF', () => {
    const records = [
      rec({ id: 1, form_data: JSON.stringify({ ordonnanceSortie: [{ categorie: 'medicament', medicament: 'Metformine' }], consignes: 'Consigne A' }) }),
      rec({ id: 2, form_data: JSON.stringify({ source: 'crh', items: [{ categorie: 'examen', examen: 'Bilan' }] }) }),
      rec({ id: 3, form_data: JSON.stringify({ inlinePrescriptions: [{ medicament: 'Amlodipine', dosage: '5' }], consignes: 'Consigne B' }) }),
    ]
    const payload = buildOrdonnancePreviewPayload(records)
    expect(payload.ordonnanceItems?.map(i => i.medicament || i.examen)).toEqual(['Metformine', 'Bilan', 'Amlodipine'])
    expect(payload.ordonnanceItems?.[2].categorie).toBe('medicament')
    expect(payload.consignes).toBe('Consigne A<br>Consigne B')
    expect(payload.prescriptionIds).toEqual([])
  })

  it('conserve le chemin legacy (ids liés + inline) quand aucun item structuré n’existe', () => {
    const records = [
      rec({ id: 1, form_data: JSON.stringify({ linkedPrescriptionIds: [4, 5], inlinePrescriptions: [{ medicament: 'X' }] }) }),
      rec({ id: 2, form_data: JSON.stringify({ linkedPrescriptionIds: [5, 6] }) }),
    ]
    const payload = buildOrdonnancePreviewPayload(records)
    expect(payload.ordonnanceItems).toBeNull()
    expect(payload.prescriptionIds).toEqual([4, 5, 6])
    expect(payload.inlinePrescriptions).toHaveLength(1)
  })
})

