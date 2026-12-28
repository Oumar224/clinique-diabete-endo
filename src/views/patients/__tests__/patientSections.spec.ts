import { describe, it, expect } from 'vitest'
import { PATIENT_SECTION_TABS } from '../patientSections'

describe('patientSections', () => {
  it('n’expose plus l’onglet Ordonnances dans le Dossier Clinic', () => {
    expect(PATIENT_SECTION_TABS['patient-dossier-clinic']).toEqual([
      { name: 'documents', label: 'Documents' },
    ])
  })
})
