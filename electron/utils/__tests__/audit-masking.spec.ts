import { describe, it, expect } from 'vitest'
import {
  MASKED_VALUE,
  isMedicalAuditModel,
  isSensitiveAuditField,
  maskAuditLine,
  maskAuditLines,
  normalizeAuditModelName,
} from '../audit-masking'

describe('audit-masking', () => {
  it('normalise les noms de modèle', () => {
    expect(normalizeAuditModelName('patients')).toBe('patients')
    expect(normalizeAuditModelName('clinical-documents')).toBe('clinical_documents')
    expect(normalizeAuditModelName('clinicalDocumentTypes')).toBe('clinical_document_types')
  })

  it('default-deny sur les modèles médicaux', () => {
    expect(isMedicalAuditModel('patient')).toBe(true)
    expect(isMedicalAuditModel('patients')).toBe(true)
    expect(isMedicalAuditModel('clinical-documents')).toBe(true)
    expect(isMedicalAuditModel('appointments')).toBe(true)
    expect(isMedicalAuditModel('vital-signs')).toBe(true)
    expect(isMedicalAuditModel('inconnu_medical_patient')).toBe(true)
  })

  it('autorise les valeurs des modèles de configuration', () => {
    expect(isMedicalAuditModel('settings')).toBe(false)
    expect(isMedicalAuditModel('services')).toBe(false)
    expect(isMedicalAuditModel('users')).toBe(false)
    expect(isMedicalAuditModel('audit-logs')).toBe(false)
  })

  it('masque toujours les champs secrets', () => {
    expect(isSensitiveAuditField('password')).toBe(true)
    expect(isSensitiveAuditField('smtp_password')).toBe(true)
    expect(isSensitiveAuditField('resetToken')).toBe(true)
    expect(isSensitiveAuditField('api_key')).toBe(true)
    expect(isSensitiveAuditField('nss')).toBe(true)
    expect(isSensitiveAuditField('nom')).toBe(false)
  })

  it('masque les valeurs médicales en conservant les noms de champs', () => {
    const masked = maskAuditLine('patient', {
      field: 'diagnostic',
      oldValue: 'Diabète type 2',
      newValue: 'Diabète type 1',
      masked: false,
      valueType: 'string',
    })
    expect(masked).toEqual({
      field: 'diagnostic',
      oldValue: MASKED_VALUE,
      newValue: MASKED_VALUE,
      masked: true,
      valueType: 'string',
    })
  })

  it('laisse null les valeurs nulles même masquées', () => {
    const masked = maskAuditLine('patient', {
      field: 'diagnostic',
      oldValue: null,
      newValue: 'Diabète',
      masked: false,
      valueType: 'string',
    })
    expect(masked.oldValue).toBeNull()
    expect(masked.newValue).toBe(MASKED_VALUE)
    expect(masked.masked).toBe(true)
  })

  it('conserve les valeurs de configuration non secrètes', () => {
    const lines = maskAuditLines('settings', [
      { field: 'currency', oldValue: 'GNF', newValue: 'EUR', masked: false, valueType: 'string' },
      { field: 'smtp_password', oldValue: 'a', newValue: 'b', masked: false, valueType: 'string' },
    ])
    expect(lines[0]).toMatchObject({ oldValue: 'GNF', newValue: 'EUR', masked: false })
    expect(lines[1]).toMatchObject({ oldValue: MASKED_VALUE, newValue: MASKED_VALUE, masked: true })
  })
})
