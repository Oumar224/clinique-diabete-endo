import { describe, it, expect } from 'vitest'
import {
  generateClinicalDocumentHtml,
  generateHdjHtml,
  generateProtocoleInsulineHtml,
} from '../../export-templates'
import {
  generateFicheReferenceHtml,
  generateLettreBilanHtml,
  generateLettreDemandeAvisHtml,
  generateOrdoGroupesHtml,
  generateOrdoSortieHtml,
} from '../../blank-form-templates'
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

function expectClassicLayout(html: string, title: string) {
  expect(html).toContain(title)
  expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
  expect(html).toContain('Arrêté de Création')
  expect(html).toContain('@page')
  expect(html.toLowerCase()).toContain('fictif')
}

describe('PDF des documents vierges — modèles d’origine', () => {
  it('fiche pratique HDJ : sections A–F, commentaires et rendez-vous', () => {
    const html = generateHdjHtml({ formData: {}, patient, hospital, logo: null })
    expect(html.toLowerCase()).toContain('holter glycémique')
    expect(html.toLowerCase()).toContain('holter tensionnel')
    expect(html.toLowerCase()).toContain('indice de pression systolique')
    expect(html.toLowerCase()).toContain('ecg')
    expect(html.toLowerCase()).toContain('hypotension orthostatique')
    expect(html.toLowerCase()).toContain('bilan sanguin')
    expect(html).toContain('Glycémie à jeun — HbA1c')
    expect(html).toContain('Commentaires')
    expect(html).toContain('Prochains rendez-vous')
    expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
    expect(html).toContain('@page')
  })

  it('fiche référence patient : structure du modèle d’origine et données auto', () => {
    const html = generateFicheReferenceHtml({ formData: {}, patient, createdAt: '2026-12-28T09:05:00' })
    expectClassicLayout(html, 'Fiche de référence de patient')
    expect(html).toContain('Prénoms et Nom')
    expect(html).toContain('Adresse de résidence')
    expect(html).toContain('Paramètres d’admission')
    expect(html).toContain('Paramètres de référence')
    expect(html).toContain('Motif de référence')
    expect(html).toContain('Le Médecin du jour / de garde')
    expect(html).toContain('28/12/2026')
  })

  it('lettre bilan ophtalmologique & cardiologique : modèle + bio récupérée', () => {
    const html = generateLettreBilanHtml({
      formData: { bilansCoches: ['bilanOphtalmologique'] },
      patient,
      hba1c: 7.4,
      dateRealisee: '2026-12-10',
      createdAt: '2026-12-28T09:05:00',
    })
    expectClassicLayout(html, 'Lettre d’adressage')
    expect(html).toContain('Cher confrère/consoeur')
    expect(html).toContain('Ophtalmologique')
    expect(html).toContain('Cardiologique')
    expect(html).toContain('7.4')
    expect(html).toContain('10/12/2026')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
  })

  it('lettre de demande d’avis : structure et champs du modèle', () => {
    const html = generateLettreDemandeAvisHtml({
      formData: { diabeteType: 'type2', nature: ['consultation', 'bilan'], motifs: 'Avis néphro' },
      patient,
      createdAt: '2026-12-28T09:05:00',
    })
    expectClassicLayout(html, 'Lettre adressage/demande d’avis')
    expect(html).toContain('Type 2')
    expect(html).toContain('Consultation')
    expect(html).toContain('Bilan')
    expect(html).toContain('Avis néphro')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
  })

  it('ordonnance patients groupés : ordonnance + quantités + signature et en-tête répété', () => {
    const meds = Array.from({ length: 16 }, (_, i) => ({ medicament: `Médicament ${i + 1}`, posologie: '1 cp matin' }))
    const html = generateOrdoGroupesHtml({
      formData: {
        groupesMedicaments: meds,
        groupesQuantites: [{ duree: '3', unite: 'mois' }],
      },
      patient,
      createdAt: '2026-12-28T09:05:00',
    })
    expectClassicLayout(html, 'ORDONNANCE MÉDICALE')
    expect(html).toContain('<strong>1.</strong> <strong>MÉDICAMENT 1</strong>')
    expect(html).toContain('Quantité suffisante pour')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
    expect((html.match(/class="classic-hdr"/g) ?? []).length).toBeGreaterThan(1)
  })

  it('ordonnance de sortie : listes, suivi et en-tête institutionnel', () => {
    const html = generateOrdoSortieHtml({
      formData: {
        corps: 'Sortie à domicile',
        medicaments: [{ designation: 'Metformine', quantite: '1 cp matin et soir' }],
        examens: [{ designation: 'HbA1c', quantite: 'à 3 mois' }],
        fournitures: [{ designation: 'Bandelettes', quantite: '1 boîte' }],
        envoyerBilanA: 'dr@example.com',
      },
      patient,
      createdAt: '2026-12-28T09:05:00',
    })
    expectClassicLayout(html, 'ORDONNANCE MÉDICALE')
    expect(html).toContain('Sortie à domicile')
    expect(html).toContain('METFORMINE')
    expect(html).toContain('HBA1C')
    expect(html).toContain('BANDELETTES')
    expect(html).toContain('Envoyer le bilan à')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
  })

  it('protocole insulinothérapie : structure commune, règles et signature', () => {
    for (const type of ['LENTE', 'SEMI-LENTE', 'FEMME ENCEINTE - LENTE', 'FEMME ENCEINTE - SEMI-LENTE']) {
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
      expect(html).toContain('Consignes :')
      expect(html).toContain('Dr BAH Elhadj Zainoul')
      expect(html).toContain('28/12/2026')
      expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
      expect(html).toContain('@page')
    }
  })

  it('conserve le rendu générique pour les schémas legacy sans gabarit dédié', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Document générique',
      formSchema: FICHE_REFERENCE_PATIENT_SCHEMA as any,
      formData: {},
      patient,
      hospital,
      logo: null,
    })
    expect(html).toContain('Document générique')
    expect(html).toContain('@page')
  })

  it('gabarits dédiés sans dépendre des schémas legacy statiques', () => {
    expect(LETTRE_BILAN_OPH_CARDIO_SCHEMA.sections.length).toBeGreaterThan(0)
    expect(LETTRE_DEMANDE_AVIS_SCHEMA.sections.length).toBeGreaterThan(0)
    expect(ORDO_GROUPES_SCHEMA.sections.length).toBeGreaterThan(0)
    expect(ORDO_SORTIE_SCHEMA.sections.length).toBeGreaterThan(0)
  })
})
