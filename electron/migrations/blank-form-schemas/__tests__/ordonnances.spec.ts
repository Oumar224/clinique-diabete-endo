import { describe, it, expect } from 'vitest'
import {
  ORDO_GROUPES_SCHEMA,
  ORDO_SORTIE_SCHEMA,
} from '../ordonnances'

describe('ordonnances schemas', () => {
  it('has repeatable medication and quantity groups plus the INSULATARD block', () => {
    const fields = ORDO_GROUPES_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.find((f) => f.key === 'groupesMedicaments')?.type).toBe('repeatable')
    expect(fields.find((f) => f.key === 'groupesQuantites')?.type).toBe('repeatable')
    expect(fields.find((f) => f.key === 'insulatardMatin')).toBeDefined()
    expect(fields.find((f) => f.key === 'insulatardSoir')).toBeDefined()
  })

  it('offers the three document types', () => {
    const type = ORDO_GROUPES_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeDocument')
    expect(type?.options?.map((o) => o.value)).toEqual([
      'ordonnance', 'lettreAdressage', 'protocoleInsulinotherapie',
    ])
  })

  it('has three repeatable lists and a wound-care preset on the sortie order', () => {
    const fields = ORDO_SORTIE_SCHEMA.sections.flatMap((s) => s.fields)
    for (const key of ['medicaments', 'examens', 'fournitures']) {
      expect(fields.find((f) => f.key === key)?.type).toBe('repeatable')
    }
    const preset = fields.find((f) => f.key === 'protocolePlaie')
    expect(preset?.type).toBe('select')
    expect((preset?.options ?? []).length).toBeGreaterThan(0)
  })

  it('removes patient identity fields from the grouped and exit orders', () => {
    for (const schema of [ORDO_GROUPES_SCHEMA, ORDO_SORTIE_SCHEMA]) {
      const fields = schema.sections.flatMap((s) => s.fields)
      for (const key of ['nomPatient', 'patient', 'age']) {
        expect(fields.some((f) => f.key === key)).toBe(false)
      }
      expect(schema.sections[0].title).toBe('Informations générales')
    }
  })
})
