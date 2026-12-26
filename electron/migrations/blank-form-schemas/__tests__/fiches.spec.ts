import { describe, it, expect } from 'vitest'
import {
  FICHE_PRATIQUE_HDJ_SCHEMA,
  FICHE_REFERENCE_PATIENT_SCHEMA,
} from '../fiches'

const IDENTITY_KEYS = [
  'nom', 'prenom', 'sexe', 'age', 'ageSecond', 'residence', 'tel',
  'prenomsNom', 'profession', 'adresse', 'personneAContacter', 'quartier', 'commune',
]

describe('fiches schemas', () => {
  it('removes patient identity fields from the HDJ form and keeps IMC', () => {
    const fields = FICHE_PRATIQUE_HDJ_SCHEMA.sections.flatMap((s) => s.fields)
    for (const key of IDENTITY_KEYS) {
      expect(fields.some((f) => f.key === key)).toBe(false)
    }
    expect(fields.find((f) => f.key === 'imc')).toBeDefined()
    expect(fields.filter((f) => f.label === 'Age')).toHaveLength(0)
    expect(FICHE_PRATIQUE_HDJ_SCHEMA.sections.find((s) => s.key === 'identite')?.title)
      .toBe('Informations générales')
  })

  it('exposes the six HDJ sections A-F plus general information and follow-up', () => {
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
  })

  it('drops the identity section and fields from the reference patient form', () => {
    expect(FICHE_REFERENCE_PATIENT_SCHEMA.sections.some((s) => s.key === 'identite')).toBe(false)
    const fields = FICHE_REFERENCE_PATIENT_SCHEMA.sections.flatMap((s) => s.fields)
    for (const key of IDENTITY_KEYS) {
      expect(fields.some((f) => f.key === key)).toBe(false)
    }
  })

  it('uses configurable urine-strip options', () => {
    const cetonurie = FICHE_REFERENCE_PATIENT_SCHEMA.sections
      .flatMap((s) => s.fields)
      .find((f) => f.key === 'constantesAdmission.cetonurie')
    expect(cetonurie?.options?.map((o) => o.value)).toEqual(['0', '1+', '2+', '3+', '4+'])
  })
})
