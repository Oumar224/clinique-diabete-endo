import { describe, it, expect } from 'vitest'
import { generateLaboResultatHtml } from '../../export-templates'

describe('PDF Résultat d’examens de laboratoire', () => {
  const hospital = {
    name: 'Clinique Diabète & Endocrinologie',
    address: 'Commune de Ratoma',
    city: 'Conakry',
    phone: '+224 620 00 00 00',
  }

  it('rend l’en-tête, les infos patient/demande, le tableau groupé par examen et les statuts', () => {
    const html = generateLaboResultatHtml({
      resultat: {
        id: 12,
        numero: 'LB-20260101-0001',
        dateDemande: '2026-01-01 08:00:00',
        dateRealisation: '2026-01-01 10:30:00',
        valideLe: '2026-01-01 11:00:00',
        statut: 'Réalisé',
        patientNom: 'Keita',
        patientPrenom: 'Mamadou',
        patientDateNaissance: '1985-04-12',
        patientNip: 'NIP-001',
        patientTelephone: '+224620000010',
        prescripteur: 'Dr Bah',
        motif: 'Bilan <b>contrôle</b>',
        conclusion: 'Diabète <contrôlé>',
        examens: [
          { id: 1, name: 'Glycémie à jeun' },
          { id: 2, name: 'Hémogramme' },
        ],
        lignes: [
          {
            examName: 'Glycémie à jeun',
            parameterName: 'Glycémie',
            value: '1.25',
            unit: 'g/L',
            referenceValues: { min: 0.7, max: 1.1 },
            isNormal: false,
            filledByName: 'Dr Aïcha',
          },
          {
            examName: 'Hémogramme',
            parameterName: 'Hémoglobine',
            value: '13.5',
            unit: 'g/dL',
            referenceValues: { min_h: 13, max_h: 17, min_f: 12, max_f: 15 },
            isNormal: true,
            filledByName: 'Dr Aïcha',
          },
          {
            examName: 'Hémogramme',
            parameterName: 'Groupe sanguin',
            value: 'A+',
            unit: null,
            referenceValues: { options: [{ value: 'A+', is_normal: true }, { value: 'O+', is_normal: true }] },
            isNormal: null,
          },
        ],
      },
      hospital,
      logoBase64: null,
      generatedAt: '01/01/2026 12:00',
    })

    expect(html).toContain('RÉSULTAT D’EXAMENS DE LABORATOIRE')
    expect(html).toContain('LB-20260101-0001')
    expect(html).toContain('Mamadou KEITA')
    expect(html).toContain('NIP-001')
    expect(html).toContain('Dr Bah')
    expect(html).toContain('Glycémie à jeun')
    expect(html).toContain('Hémogramme')
    expect(html).toContain('Valeurs de référence')
    expect(html).toContain('0.7 – 1.1')
    expect(html).toContain('H : 13 – 17')
    expect(html).toContain('F : 12 – 15')
    expect(html).toContain('A+ / O+')
    expect(html).toContain('1.25')
    expect(html).toContain('g/L')
    expect(html).toContain('Normal')
    expect(html).toContain('Anormal')
    expect(html).toContain('Dr Aïcha')
    expect(html).toContain('&lt;b&gt;contrôle&lt;/b&gt;')
    expect(html).toContain('Diabète &lt;contrôlé&gt;')
    expect(html).not.toContain('<b>contrôle</b>')
    expect(html).not.toContain('<contrôlé>')
    expect(html).toContain('Document généré le 01/01/2026 12:00')
  })

  it('gère une demande externe sans résultat (cas partiel/vide)', () => {
    const html = generateLaboResultatHtml({
      resultat: {
        id: 99,
        numero: null,
        patientNom: 'Camara',
        patientPrenom: 'Fatou',
        patientExterne: true,
        patientDateNaissance: '1990-03-04',
        patientTelephone: '+224600000003',
        prescripteur: 'Dr Bah',
        prescripteurStructure: 'Cabinet Espoir',
        examens: [{ id: 1, name: 'NFS' }],
        lignes: [],
      },
      hospital,
      logoBase64: null,
      generatedAt: '01/01/2026 12:00',
    })

    expect(html).toContain('LB-99')
    expect(html).toContain('Fatou CAMARA')
    expect(html).toContain('Patient externe')
    expect(html).toContain('Dr Bah — Cabinet Espoir')
    expect(html).toContain('Aucun résultat saisi pour cette demande.')
    expect(html).toContain('NFS')
    expect(html).not.toContain('Anormal')
  })
})
