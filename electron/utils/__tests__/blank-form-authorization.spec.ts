import { describe, it, expect } from 'vitest'
import {
  APP_ROLES,
  BLANK_FORM_READ_ROLES,
  BLANK_FORM_WRITE_ROLES,
} from '../authorization'

describe('blank-form roles', () => {
  it('uses only known application roles', () => {
    for (const role of [...BLANK_FORM_READ_ROLES, ...BLANK_FORM_WRITE_ROLES]) {
      expect(APP_ROLES).toContain(role)
    }
  })

  it('gives read access to every role that can open a patient file', () => {
    expect([...BLANK_FORM_READ_ROLES]).toEqual([
      'MEDECIN', 'SECRETAIRE', 'PHARMACIEN', 'COMPTABLE', 'ADMIN', 'INFIRMIER',
    ])
  })

  it('restricts write/sign to doctor, secretariat and admin', () => {
    expect([...BLANK_FORM_WRITE_ROLES]).toEqual(['MEDECIN', 'SECRETAIRE', 'ADMIN'])
    expect(BLANK_FORM_WRITE_ROLES).not.toContain('INFIRMIER')
  })
})
