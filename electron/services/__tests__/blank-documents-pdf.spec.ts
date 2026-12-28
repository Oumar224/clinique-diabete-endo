import { describe, it, expect } from 'vitest'
import {
  generateClinicalDocumentHtml,
  generateHdjHtml,
  generateProtocoleInsulineHtml,
} from '../../export-templates'
import { FICHE_REFERENCE_PATIENT_SCHEMA } from '../../migrations/blank-form-schemas/fiches'
import { LETTRE_BILAN_OPH_CARDIO_SCHEMA, LETTRE_DEMANDE_AVIS_SCHEMA } from '../../migrations/blank-form-schemas/lettres'
import { ORDO_GROUPES_SCHEMA, ORDO_SORTIE_SCHEMA } from '../../migrations/blank-form-schemas/ordonnances'

const patient = {
  civilite: 'M', nom: 'Fictif', prenom: 'Patient', date_naissance: '1985-04-12',
  nir: 'NIR-FICTIF-001', telephone: '+224620000001', nip: 'NIP-FICTIF-001',
  allergies: [], adresse: 'Conakry', region: 'Conakry',
}
const hospital = {
  name: 'Clinique Diabète & Endocrinologie',
  address: 'Commune de Ratoma, Conakry',
  phone: '+224 620 00 00 00',
  city: 'Conakry',
  regNumber: 'REG-FICTIF',
}

function expectInstitutionalLayout(html: string, title: string) {
  expect(html).toContain(title)
  expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
  expect(html).toContain('@page')
  expect(html).toContain('signature')
  expect(html.toLowerCase()).toContain('fictif')
}

describe('PDF des documents vierges — structure et en-têtes institutionnels', () => {
  it('fiche pratique HDJ : sections A–F, commentaires et rendez-vous', () => {
    const html = generateHdjHtml({ formData: {}, patient, hospital, logo: null })
    expect(html.toLowerCase()).toContain('holter glycémique')
    expect(html.toLowerCase()).toContain('holter tensionnel')
    expect(html.toLowerCase()).toContain('indice de pression systolique')
    expect(html.toLowerCase()).toContain('ecg')
    expect(html.toLowerCase()).toContain('hypotension orthostatique')
    expect(html.toLowerCase()).toContain('bilan sanguin')
    expect(html).toContain('Commentaires')
    expect(html).toContain('Prochains rendez-vous')
    expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
    expect(html).toContain('@page')
  })

  it('fiche référence patient : sections admission, constantes, suivi, référence et signature', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Fiche de référence patient', formSchema: FICHE_REFERENCE_PATIENT_SCHEMA as any,
      formData: {}, patient, hospital, logo: null,
    })
    expectInstitutionalLayout(html, 'Fiche de référence patient')
    expect(html).toContain('Symptômes d')
    expect(html).toContain('admission')
    expect(html).toContain('Constantes — admission')
    expect(html).toContain('Motif de référence')
    expect(html).toContain('Fait à Conakry le')
  })

  it('lettre bilan ophtalmologique & cardiologique : structure et champs', () => {
    const html = generateClinicalDocumentHtml({
      title: "Lettre d'adressage", formSchema: LETTRE_BILAN_OPH_CARDIO_SCHEMA as any,
      formData: {}, patient, hospital, logo: null,
    })
    expectInstitutionalLayout(html, "Lettre d'adressage")
    expect(html).toContain('Ophtalmologique')
    expect(html).toContain('Cardiologique')
  })

  it('lettre de demande d’avis : structure et champs', () => {
    const html = generateClinicalDocumentHtml({
      title: "Lettre adressage/demande d'avis", formSchema: LETTRE_DEMANDE_AVIS_SCHEMA as any,
      formData: {}, patient, hospital, logo: null,
    })
    expectInstitutionalLayout(html, "Lettre adressage/demande d'avis")
    expect(html).toContain('Diabétique de type')
    expect(html).toContain('Type 1')
    expect(html).toContain('Motif')
  })

  it('ordonnance patients groupés : groupes de médicaments et quantités', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Ordonnance — patients groupés', formSchema: ORDO_GROUPES_SCHEMA as any,
      formData: {}, patient, hospital, logo: null,
    })
    expectInstitutionalLayout(html, 'Ordonnance — patients groupés')
    expect(html).toContain('Groupes de médicaments')
    expect(html).toContain('Groupes de quantités')
    expect(html).toContain('INSULATARD')
  })

  it('ordonnance de sortie : listes et suivi', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Ordonnance de sortie', formSchema: ORDO_SORTIE_SCHEMA as any,
      formData: {}, patient, hospital, logo: null,
    })
    expectInstitutionalLayout(html, 'Ordonnance de sortie')
    expect(html).toContain('Médicaments')
    expect(html).toContain('Examens')
    expect(html).toContain('Fournitures')
    expect(html).toContain('Protocole de soins de plaie')
  })

  it('protocole insulinothérapie : structure commune et 4 types', () => {
    for (const type of ['LENTE', 'SEMI-LENTE', 'FEMME ENCEINTE-LENTE', 'FEMME ENCEINTE-SEMI-LENTE']) {
      const html = generateProtocoleInsulineHtml({
        title: 'Protocole insulinothérapie',
        formData: { typeInsuline: type },
        patient,
        hospital,
        generatedAt: new Date(2026, 11, 28, 9, 0),
      })
      expect(html.toLowerCase()).toContain('protocole')
      expect(html.toLowerCase()).toContain('insulinothérapie')
      expect(html.toLowerCase()).toContain('lisez ci-dessous attentivement')
      expect(html.toLowerCase()).toContain('actrapid')
      expect(html.toLowerCase()).toMatch(/insulatard|insuline lente/)
      expect(html).toContain('28/12/2026')
      expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
      expect(html).toContain('@page')
    }
  })
})
