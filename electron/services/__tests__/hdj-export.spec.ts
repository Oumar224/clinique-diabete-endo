import { describe, it, expect } from 'vitest'
import { generateHdjHtml } from '../../export-templates'

describe('generateHdjHtml — fiche pratique HDJ', () => {
  const patient = { civilite: 'M', nom: 'Doe', prenom: 'John', date_naissance: '1990-01-01', nip: 'NIP-1' }
  const hospital = { name: 'Clinique CDE', address: 'Conakry' }

  it('rend les zones formatées, les sections, les calculs IPS/HO, le bilan sang et les courbes', () => {
    const formData = {
      date: '2026-12-26',
      motif: 'Autres',
      motifAutre: 'Suivi spécial',
      poids: 70,
      taille: 175,
      plaintesDuJour: '<p><strong>Douleurs</strong> diffuses</p>',
      traitementActuel: '<p>Metformine</p>',
      examenPhysique: '<p>Bon état général</p>',
      glycemie1: 1.2,
      glycemie2: 1.5,
      taMesures: [
        { systolique: 130, diastolique: 85, fc: 76 },
        { systolique: 140, diastolique: 90, fc: 80 },
      ],
      taMoyenneHistorique: { systolique: 125, diastolique: 80, fc: 70 },
      taBrasDroit: 120,
      taChevilleDroite: 150,
      taBrasGauche: 90,
      taChevilleGauche: 150,
      rythmeSinusal: 'Oui',
      fcEcg: 78,
      commentaireEnvoyerEcg: '<p>ECG à envoyer au <em>cardiologue</em></p>',
      'ho_allongée_sys': 120,
      'ho_allongée_dia': 80,
      ho_assise_sys: 145,
      ho_assise_dia: 80,
      bilanStatique: 'Glycémie à jeun — HbA1c',
      dernierExamenSang: {
        requestId: 3,
        date: '2026-12-19',
        examName: 'Bilan sanguin',
        results: [{ parameterName: 'Glycémie', value: '1.2', unit: 'g/L' }],
      },
      commentaireBilanSanguin: '<p>À <strong>jeun</strong></p>',
      graphiques: {
        ta: {
          title: 'TA moyenne (mmHg)',
          labels: ['2026-12-01', '2026-12-26'],
          series: [
            { name: 'TA systolique', color: '#0E6B6A', values: [110, 135] },
            { name: 'TA diastolique', color: '#C8A24A', values: [70, 87.5] },
          ],
        },
      },
      commentaires: '<p>RAS</p>',
      prochainRdv1: '2027-01-10',
      prochainRdv2: '2027-02-10',
    }
    const html = generateHdjHtml({ formData, patient, hospital, logo: null, signedByName: 'Dr Test', signedAt: '2026-12-26T10:00:00.000Z' })

    expect(html).not.toContain('class="cde-cover"')
    expect(html).toContain('Fiche pratique HDJ')
    expect(html).toContain('DOE John')
    expect(html).toContain('Autres — Suivi spécial')
    expect(html).toContain('Plaintes du jour')
    expect(html).toContain('<strong>Douleurs</strong>')
    expect(html).toContain('Traitement actuel')
    expect(html).toContain('Examen physique')
    expect(html).toContain('Section A — Holter glycémique')
    expect(html).toContain('Section B — Holter tensionnel')
    expect(html).toContain('Moyenne du jour')
    expect(html).toContain('135') // moyenne systolique (130 + 140) / 2
    expect(html).toContain('Moyenne historique')
    expect(html).toContain('125')
    expect(html).toContain('Section C — Indice de pression systolique')
    expect(html).toContain('0.8') // IPS droit 120 / 150
    expect(html).toContain('0.6') // IPS gauche 90 / 150
    expect(html).toContain('Oui') // AOMI suspect IPS < 0.8
    expect(html).toContain('Commentaire — Envoyer ECG')
    expect(html).toContain('<em>cardiologue</em>')
    expect(html).toContain('Section E — Test d’hypotension orthostatique')
    expect(html).toContain('+25 mmHg')
    expect(html).toContain('Dernier examen de type sang')
    expect(html).toContain('Glycémie')
    expect(html).toContain('1.2')
    expect(html).toContain('Commentaire — Bilan sanguin')
    expect(html).toContain('<strong>jeun</strong>')
    expect(html).toContain('Courbes et graphiques')
    expect(html).toContain('<polyline')
    expect(html).toContain('TA systolique')
    expect(html).toContain('Rendez-vous HDJ')
    expect(html).toContain('Rendez-vous de suivi')
    expect(html).toContain('Dr Test')
  })
})

