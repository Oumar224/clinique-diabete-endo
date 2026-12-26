import { describe, it, expect } from 'vitest'
import {
  buildHdjGraphiques,
  computeHdjAomi,
  computeHdjDerived,
  computeHdjHistoriqueMoyennes,
  computeHdjHo,
  computeHdjImc,
  computeHdjIps,
  computeHdjTaMoyennes,
  mapBloodExamResults,
  normalizeHdjFormData,
  pickLatestBloodRequest,
} from '../hdj'

describe('hdj utils', () => {
  it('normalise un ancien document (taSystolique/taDiastolique/fc) vers taMesures', () => {
    const data = normalizeHdjFormData({ taSystolique: 120, taDiastolique: 80, fc: 70, glycemie1: 1.2 })
    expect(data.taMesures).toHaveLength(1)
    expect(data.taMesures[0].systolique).toBe(120)
    expect(data.taMesures[0].diastolique).toBe(80)
    expect(data.taMesures[0].fc).toBe(70)
    expect(data.plaintesDuJour).toBe('')
    expect(data.dernierExamenSang).toEqual({ requestId: null, date: null, examName: undefined, results: [] })
  })

  it('calcule les moyennes TA du jour et historique', () => {
    const data = normalizeHdjFormData({
      taMesures: [
        { systolique: 120, diastolique: 80, fc: 70 },
        { systolique: 140, diastolique: 90, fc: 80 },
      ],
    })
    expect(computeHdjTaMoyennes(data)).toEqual({ systolique: 130, diastolique: 85, fc: 75 })
    const histo = computeHdjHistoriqueMoyennes([
      { date: '2026-12-01', formData: { taSystolique: 110, taDiastolique: 70, fc: 60 } },
      { date: '2026-12-02', formData: { taMesures: [{ systolique: 130, diastolique: 90, fc: 80 }] } },
    ])
    expect(histo).toEqual({ systolique: 120, diastolique: 80, fc: 70 })
  })

  it('calcule IPS = TA bras / TA cheville et AOMI suspect si IPS < 0.8', () => {
    expect(computeHdjIps(120, 150)).toBe(0.8)
    expect(computeHdjIps(100, 150)).toBe(0.67)
    expect(computeHdjIps(120, 0)).toBeNull()
    expect(computeHdjAomi(0.9, 0.79)).toBe('Oui')
    expect(computeHdjAomi(0.9, 0.8)).toBe('Non')
    expect(computeHdjAomi(null, null)).toBe('')
  })

  it('détermine la présence d’HO si une variation dépasse +20 ou -20', () => {
    const positive = computeHdjHo({
      'ho_allongée_sys': 120,
      'ho_allongée_dia': 80,
      ho_assise_sys: 141,
      ho_assise_dia: 80,
    })
    expect(positive.presenceHo).toBe('Oui')
    expect(positive.observationHo).toContain('+21')
    const negative = computeHdjHo({
      'ho_allongée_sys': 160,
      'ho_allongée_dia': 90,
      ho_debout1min_sys: 139,
      ho_debout1min_dia: 90,
    })
    expect(negative.presenceHo).toBe('Oui')
    expect(negative.observationHo).toContain('-21')
    const normal = computeHdjHo({
      'ho_allongée_sys': 120,
      'ho_allongée_dia': 80,
      ho_debout3min_sys: 140,
      ho_debout3min_dia: 80,
    })
    expect(normal.presenceHo).toBe('Non')
    expect(computeHdjHo({}).presenceHo).toBe('')
  })

  it('calcule l’IMC', () => {
    expect(computeHdjImc(70, 175)).toBe(22.9)
    expect(computeHdjImc(null, 175)).toBeNull()
  })

  it('sélectionne le dernier examen de type sang et mappe ses résultats', () => {
    const requests = [
      { id: 1, type: 'laboratoire', prelevementType: 'Sang', plannedDate: '2026-12-01' },
      { id: 2, type: 'laboratoire', prelevementType: 'Urine', plannedDate: '2026-12-20' },
      { id: 3, type: 'laboratoire', prelevementType: 'sang', realizedAt: '2026-12-19 10:00:00' },
      { id: 4, type: 'imagerie', prelevementType: 'Sang', plannedDate: '2026-12-25' },
    ]
    const latest = pickLatestBloodRequest(requests)
    expect(latest.id).toBe(3)
    const snapshot = mapBloodExamResults(latest, [
      { parameterName: 'Glycémie', value: '1.2', parameterUnit: 'g/L', examName: 'Bilan sanguin' },
      { parameterName: 'Vide', value: '' },
    ])
    expect(snapshot.requestId).toBe(3)
    expect(snapshot.date).toBe('2026-12-19')
    expect(snapshot.examName).toBe('Bilan sanguin')
    expect(snapshot.results).toEqual([{ parameterName: 'Glycémie', value: '1.2', unit: 'g/L' }])
  })

  it('construit les courbes TA/FC/Glycémie/Bio et les valeurs dérivées', () => {
    const current = normalizeHdjFormData({
      date: '2026-12-26',
      taMesures: [{ systolique: 130, diastolique: 85, fc: 76 }],
      glycemie1: 1.1, glycemie2: 1.4,
      taBrasDroit: 120, taChevilleDroite: 150,
      taBrasGauche: 100, taChevilleGauche: 150,
      'ho_allongée_sys': 120,
      ho_assise_sys: 145,
      dernierExamenSang: { requestId: 3, date: '2026-12-19', results: [{ parameterName: 'Glycémie', value: '1.2', unit: 'g/L' }] },
    })
    const history = [
      { date: '2026-12-01', formData: { taSystolique: 110, taDiastolique: 70, fc: 62, glycemie1: 1.3 } },
    ]
    const derived = computeHdjDerived(current, history)
    expect(derived.ipsDroit).toBe(0.8)
    expect(derived.ipsGauche).toBe(0.67)
    expect(derived.aomiSuspect).toBe('Oui')
    expect(derived.presenceHo).toBe('Oui')
    expect(derived.taMoyenneHistorique).toEqual({ systolique: 110, diastolique: 70, fc: 62 })
    const graphs = buildHdjGraphiques(current, history)
    expect(graphs.ta?.labels).toEqual(['2026-12-01', '2026-12-26'])
    expect(graphs.ta?.series[0].values).toEqual([110, 130])
    expect(graphs.fc?.series[0].values).toEqual([62, 76])
    expect(graphs.glycemie?.series[0].values).toEqual([1.3, 1.25])
    expect(graphs.bio?.labels).toEqual(['Glycémie'])
    expect(graphs.bio?.series[0].values).toEqual([1.2])
  })
})

