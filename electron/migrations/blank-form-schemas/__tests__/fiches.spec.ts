import { describe, it, expect } from 'vitest'
import {
  FICHE_PRATIQUE_HDJ_SCHEMA,
  FICHE_REFERENCE_PATIENT_SCHEMA,
} from '../fiches'

describe('fiches schemas', () => {
  it('keeps the two "Age" fields of the HDJ form and the IMC field', () => {
    const fields = FICHE_PRATIQUE_HDJ_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.filter((f) => f.label === 'Age')).toHaveLength(2)
    expect(fields.find((f) => f.key === 'imc')).toBeDefined()
  })

  it('exposes the six HDJ sections A–F plus identity and follow-up', () => {
    expect(FICHE_PRATIQUE_HDJ_SCHEMA.sections.map((s) => s.key)).toEqual([
      'identite', 'holterGlycemique', 'holterTensionnel', 'ips', 'ecg',
      'hypotensionOrthostatique', 'bilanBiologique', 'commentaires', 'prochainsRdv',
    ])
  })

  it('reuses the constants sub-schema twice, with Taille only on admission', () => {
    const fields = FICHE_REFERENCE_PATIENT_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.some((f) => f.key === 'constantesAdmission.taille')).toBe(true)
    expect(fields.some((f) => f.key === 'constantesReference.taille')).toBe(false)
    expect(fields.some((f) => f.key === 'constantesReference.glycemie')).toBe(true)
    expect(fields.find((f) => f.key === 'personneAContacter')?.label).toBe('Personne à contacter')
  })

  it('uses configurable urine-strip options', () => {
    const cetonurie = FICHE_REFERENCE_PATIENT_SCHEMA.sections
      .flatMap((s) => s.fields)
      .find((f) => f.key === 'constantesAdmission.cetonurie')
    expect(cetonurie?.options?.map((o) => o.value)).toEqual(['0', '1+', '2+', '3+', '4+'])
  })
})
