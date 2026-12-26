import { describe, it, expect } from 'vitest'
import {
  INSULINE_RANGES,
  PROTOCOLE_INSULINE_LENTE_SCHEMA,
  PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
} from '../protocoles'

describe('protocoles schemas', () => {
  it('has the eight literal glycemic ranges and 21 editable dose cells', () => {
    expect(INSULINE_RANGES).toEqual([
      '<0,80', '0,80–1,09', '1,10–1,49', '1,50–1,99',
      '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
    ])
    const fields = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    const doses = fields.filter((f) => /^dose_\d+_\d+$/.test(f.key))
    expect(doses).toHaveLength(24)
    expect(doses.filter((f) => f.type === 'number')).toHaveLength(21)
    expect(fields.find((f) => f.key === 'dose_7_0')?.type).toBe('static')
  })

  it('adds one basal field for LENTE and two for SEMI-LENTE', () => {
    const lente = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    const semi = PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    expect(lente.find((f) => f.key === 'insulatardSoir')).toBeDefined()
    expect(lente.find((f) => f.key === 'insulatardMatin')).toBeDefined()
    expect(semi.find((f) => f.key === 'insulatardMatin')).toBeDefined()
    expect(semi.find((f) => f.key === 'insulatardSoir')).toBeDefined()
  })

  it('drives both templates with the typeInsuline discriminator', () => {
    const lente = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeInsuline')
    const semi = PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeInsuline')
    expect(lente?.defaultValue).toBe('LENTE')
    expect(semi?.defaultValue).toBe('SEMI-LENTE')
  })

  it('removes the patient name field from both protocols', () => {
    for (const schema of [PROTOCOLE_INSULINE_LENTE_SCHEMA, PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA]) {
      const fields = schema.sections.flatMap((s) => s.fields)
      expect(fields.some((f) => f.key === 'nomPrenoms')).toBe(false)
      expect(fields.some((f) => f.key === 'typeInsuline')).toBe(true)
      expect(schema.sections[0].title).toBe('Informations générales')
    }
  })

  it('expose le facteur de pondération et la plage 0,80–1,09', () => {
    for (const schema of [PROTOCOLE_INSULINE_LENTE_SCHEMA, PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA]) {
      const fields = schema.sections.flatMap((s) => s.fields)
      expect(fields.find((f) => f.key === 'facteurPonderation')?.type).toBe('number')
      expect(fields.find((f) => f.key === 'range_1')?.text).toBe('0,80–1,09')
      expect(fields.find((f) => f.key === 'dose_1_0')?.label).toContain('0,80–1,09')
    }
  })
})
