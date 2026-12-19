import { describe, it, expect } from 'vitest'
import { diffAuditValues, serializeAuditValue, auditValueType } from '../audit-diff'

describe('audit-diff', () => {
  it('ne retourne que les champs modifiés', () => {
    const changes = diffAuditValues(
      { nom: 'Dupont', prenom: 'Jean', age: 40 },
      { nom: 'Dupont', prenom: 'Paul', age: 40 },
    )
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({
      field: 'prenom',
      oldValue: 'Jean',
      newValue: 'Paul',
      valueType: 'string',
    })
  })

  it('création → tous les champs renseignés de after', () => {
    const changes = diffAuditValues(null, { id: 1, nom: 'Diallo', vide: null })
    expect(changes.map(c => c.field)).toEqual(['id', 'nom'])
    expect(changes[0]).toMatchObject({ oldValue: null, newValue: '1', valueType: 'number' })
  })

  it('suppression → tous les champs renseignés de before', () => {
    const changes = diffAuditValues({ id: 1, nom: 'Diallo' }, null)
    expect(changes).toHaveLength(2)
    expect(changes[1]).toMatchObject({ field: 'nom', oldValue: 'Diallo', newValue: null })
  })

  it('ignore les champs listés dans ignoreFields', () => {
    const changes = diffAuditValues(
      { a: 1, updated_at: 'x' },
      { a: 2, updated_at: 'y' },
      { ignoreFields: ['updated_at'] },
    )
    expect(changes.map(c => c.field)).toEqual(['a'])
  })

  it('tronque les valeurs longues', () => {
    const longText = 'a'.repeat(1000)
    const changes = diffAuditValues({ note: 'court' }, { note: longText }, { maxValueLength: 20 })
    expect(changes[0].newValue!.length).toBeLessThanOrEqual(20)
    expect(changes[0].newValue!.endsWith('…')).toBe(true)
  })

  it('gère les objets et la sérialisation stable', () => {
    expect(serializeAuditValue({ b: 1, a: 2 })).toBe('{"a":"2","b":"1"}')
    expect(serializeAuditValue(['x', 'y'])).toBe('[x,y]')
    expect(auditValueType([1])).toBe('array')
    expect(auditValueType(null)).toBe('null')
    expect(auditValueType(true)).toBe('boolean')
  })

  it('retourne un tableau vide pour deux valeurs non-objet', () => {
    expect(diffAuditValues('a', 'b')).toEqual([])
    expect(diffAuditValues(null, null)).toEqual([])
  })
})
