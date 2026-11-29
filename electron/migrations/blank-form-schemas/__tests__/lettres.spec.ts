import { describe, it, expect } from 'vitest'
import {
  LETTRE_BILAN_OPH_CARDIO_SCHEMA,
  LETTRE_DEMANDE_AVIS_SCHEMA,
} from '../lettres'

describe('lettres schemas', () => {
  it('exposes the two checkbox items and HbA1c on the bilan letter', () => {
    const fields = LETTRE_BILAN_OPH_CARDIO_SCHEMA.sections.flatMap((s) => s.fields)
    const checked = fields.filter((f) => f.type === 'checkbox').flatMap((f) => f.options ?? [])
    expect(checked.map((o) => o.value)).toEqual(['bilanOphtalmologique', 'bilanCardiologique'])
    expect(fields.find((f) => f.key === 'hba1c')?.type).toBe('number')
    expect(fields.some((f) => f.type === 'static' && f.text?.includes('Dr BAH'))).toBe(true)
  })

  it('offers the three nature checkboxes and a type select on the avis letter', () => {
    const fields = LETTRE_DEMANDE_AVIS_SCHEMA.sections.flatMap((s) => s.fields)
    const nature = fields.find((f) => f.key === 'nature')
    expect(nature?.options?.map((o) => o.value)).toEqual(['consultation', 'bilan', 'suivi'])
    expect(fields.find((f) => f.key === 'diabeteType')?.type).toBe('select')
  })
})
