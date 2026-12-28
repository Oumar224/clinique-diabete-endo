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
    expect(html).toContain('class="protocole-info-grid"')
    expect(html).toContain('class="crh-section-content protocole-section-content"')
    expect(html).toContain('protocole-info-label">Date :</span><span class="protocole-info-value">28/12/2026 à 15:45</span>')
    expect(html).toContain('protocole-info-label">Type d’insuline :</span><span class="protocole-info-value">LENTE</span>')
    expect(html).toContain('protocole-info-label">Type :</span><span class="protocole-info-value">Lantus</span>')
    expect(html).toContain('protocole-info-label">Période :</span><span class="protocole-info-value">Matin</span>')
    expect(html).toContain('protocole-info-label">Dose :</span><span class="protocole-info-value">12 UI</span>')
  })

  it('affiche les champs semi-lente dans la grille Informations', () => {
    const html = generateProtocoleInsulineHtml({
      formData: {
        typeInsuline: 'SEMI-LENTE',
        insulatardMatin: 8,
        insulatardSoir: 6,
      },
      patient: { prenom: 'Jane', nom: 'Doe' },
      generatedAt: new Date(2026, 11, 28, 15, 45),
    })
    expect(html).toContain('protocole-info-label">Nom et Prénoms :</span><span class="protocole-info-value">Jane DOE</span>')
    expect(html).toContain('protocole-info-label">Insulatard du matin :</span><span class="protocole-info-value">8 UI</span>')
    expect(html).toContain('protocole-info-label">Insulatard du soir :</span><span class="protocole-info-value">6 UI</span>')
    expect(html).toContain('Concernant votre Insuline semi-lente INSULATARD : 8 UI le matin / 6 UI le soir')
  })
})
