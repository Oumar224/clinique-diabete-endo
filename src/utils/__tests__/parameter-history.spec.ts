import { describe, it, expect } from 'vitest'
import { PARAMETER_META, PARAMETER_GROUPS, formatValue, getFieldValue } from '../parameter-history'

const formData = {
  admission: { dateEntree: '2025-06-01' },
  bilanInitial: {
    examenPhysique: { taille: 175 },
    vitalSignsHistory: [
      { date: '2025-05-01T08:00:00.000Z', glycemieJeun: 1.0, glycemiePostPrandiale: 1.4, glycosurie: '+', glucosurie: '++', poids: 68, termeJours: 3 },
      { date: '2025-06-01T08:00:00.000Z', glycemieJeun: 1.1, glycemiePostPrandiale: 1.5, glycosurie: '++', glucosurie: '', poids: 70, termeJours: 5 },
    ],
  },
  donneesMaternelles: { pregestationnels: { poidsPregestationnel: 60 } },
  evolutionPonderale: {
    lignes: [
      { date: '2025-05-01T08:00:00.000Z', poids: 92, imc: 31.2, tourTaille: 108 },
    ],
  },
  priseEnCharge: {
    insulines: [{ _key: 'i-1', insuline: 'Insulatard', dose: 10, horaire: 'matin' }],
    protocole: { insulatardMatin: 10, insulatardSoir: null, lenteSoir: 6 },
  },
  equilibreGlycemique: { hypoglycemies: true, hyperglycemies: false, hba1c: 6.1, equilibre: 'satisfaisant' },
  conclusion: { decision: 'surveillance' },
  suivi: { intensification: false, controlePonderal: 'en_cours' },
}

function extract(path: string) {
  const meta = PARAMETER_META[path]
  expect(meta, path).toBeDefined()
  return meta.extract!(formData as any)
}

describe('parameter-history — extracteurs du noyau', () => {
  it('distingue glycosurie (obésité) de glucosurie (CRH)', () => {
    expect(extract('bilanInitial.examenPhysique.glycosurie')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: '+' },
      { date: '2025-06-01T08:00:00.000Z', value: '++' },
    ])
  })

  it('calcule la prise de poids par mesure', () => {
    expect(extract('bilanInitial.examenPhysique.prisePoids')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: 8 },
      { date: '2025-06-01T08:00:00.000Z', value: 10 },
    ])
  })

  it('extrait termeJours en série', () => {
    expect(extract('bilanInitial.examenPhysique.termeJours').map((e: any) => e.value)).toEqual([3, 5])
  })

  it('extrait les lignes evolutionPonderale', () => {
    expect(extract('evolutionPonderale.lignes.poids')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: 92 },
    ])
    expect(extract('evolutionPonderale.lignes.imc')[0].value).toBe(31.2)
    expect(extract('evolutionPonderale.lignes.tourTaille')[0].value).toBe(108)
  })

  it('formate les booléens du noyau', () => {
    expect(formatValue('equilibreGlycemique.hypoglycemies', true)).toBe('Oui')
    expect(formatValue('equilibreGlycemique.hyperglycemies', false)).toBe('Non')
    expect(formatValue('suivi.intensification', false)).toBe('Non')
  })

  it('résout les paths directs via getFieldValue', () => {
    expect(getFieldValue(formData, 'equilibreGlycemique.lignes.gaj.resultat')).toBeUndefined()
    expect(getFieldValue(formData, 'priseEnCharge.protocole.insulatardMatin')).toBe(10)
    expect(getFieldValue(formData, 'conclusion.decision')).toBe('surveillance')
  })

  it('ne mute jamais les groupes existants', () => {
    expect(PARAMETER_GROUPS.vitals).toHaveLength(13)
    expect(PARAMETER_GROUPS.vitals).toContain('bilanInitial.examenPhysique.imc')
  })
})
