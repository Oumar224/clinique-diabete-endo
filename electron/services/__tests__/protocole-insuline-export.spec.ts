import { describe, it, expect } from 'vitest'
import { generateProtocoleInsulineHtml } from '../../export-templates'

describe('PDF Protocole insulinothérapie', () => {
  it('affiche type, période, dose UI, intervalles personnalisés, date/heure auto et consignes du template', () => {
    const html = generateProtocoleInsulineHtml({
      formData: {
        typeInsuline: 'LENTE',
        typeInsulineLente: 'Lantus',
        periode: 'matin',
        doseLente: 12,
        facteurPonderation: 0.01,
        rangeLabels: ['<0,70', '0,80–1,00', '1,10–1,49', '1,50–1,99', '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00'],
        dose_1_0: 10,
      },
      patient: { prenom: 'Jane', nom: 'Doe' },
      hospital: { name: 'Clinique Diabète & Endocrinologie' },
      generatedAt: new Date(2026, 11, 28, 15, 45),
    })
    expect(html).toContain('Protocole d’insulinothérapie')
    expect(html).toContain('Type d’insuline')
    expect(html).toContain('LENTE')
    expect(html).toContain('Lantus')
    expect(html).toContain('Matin')
    expect(html).toContain('12 UI')
    expect(html).toContain('0,80–1,00')
    expect(html).toContain('28/12/2026')
    expect(html).toContain('15:45')
    expect(html).toContain('Boire beaucoup d’eau et consulter')
    expect(html).toContain('Respecter les horaires de repas')
    expect(html).toContain('Ne jamais doubler une dose sans avis médical')
  })
})
