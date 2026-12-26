import { describe, it, expect } from 'vitest'
import {
  resolveClinicalFormSchema,
  clinicalSchemaToFields,
  generateCustomFieldsSectionHtml,
  generateCoverPageHtml,
  generateCrhDiabeteHtml,
  generateClinicalDocumentHtml,
  generateIndicateursReportHtml,
} from '../../export-templates'
import {
  CLINICAL_DOCUMENT_TYPE_VARIANTS,
  buildVariantSchema,
} from '../../migrations/lib/clinical-form-schemas'

describe('Résolution de schéma pour les exports', () => {
  it('résout un schéma v2 autonome', () => {
    const resolved = resolveClinicalFormSchema({
      version: 2,
      tabs: [{ key: 't1', title: 'T1', sections: [{ key: 's1', fields: [{ key: 'f1', type: 'text' }] }] }],
      customFields: [{ key: 'c1', label: 'Custom', type: 'text' }],
    })
    expect(resolved).not.toBeNull()
    expect(resolved!.tabs).toHaveLength(1)
    expect(resolved!.customFields).toHaveLength(1)
    expect(clinicalSchemaToFields(resolved!).map(f => f.key)).toEqual(['f1', 'c1'])
  })

  it('résout les variantes par héritage avec hiddenTabs', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRH_CARDIO')!
    const schema = buildVariantSchema(variant)
    expect(schema.extends).toBe('CRH_DIABETE')
    expect(schema.hiddenTabs).toContain('ficheDiabete')

    const resolved = resolveClinicalFormSchema(schema)!
    expect(resolved.hiddenTabs).toContain('ficheDiabete')
    const keys = resolved.tabs!.map(t => t.key)
    expect(keys).toContain('admission')
    expect(keys).not.toContain('ficheDiabete')
    // Un schéma sans onglets ni héritage reste valide et vide
    const empty = resolveClinicalFormSchema({ version: 2 })!
    expect(empty.tabs).toEqual([])
    expect(resolveClinicalFormSchema([])).toBeNull()
  })

  it('les variantes CRC masquent la fiche diabète et gardent l\u2019évolution visible', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRC_CARDIO')!
    const schema = buildVariantSchema(variant)
    expect(schema.extends).toBe('CRC_DIABETE')
    expect(schema.hiddenTabs).toContain('ficheDiabete')
    expect(schema.hiddenTabs).not.toContain('evolution')

    const resolved = resolveClinicalFormSchema(schema)!
    expect(resolved.hiddenTabs).not.toContain('evolution')
    const keys = resolved.tabs!.map(t => t.key)
    expect(keys).not.toContain('ficheDiabete')
    expect(keys).toContain('evolution')
  })

  it('rend les champs personnalisés en HTML générique', () => {
    const html = generateCustomFieldsSectionHtml(
      [
        { key: 'note', label: 'Note <b>', type: 'text' },
        { key: 'suivi', label: 'Suivi', type: 'checkbox' },
        { key: 'liste', label: 'Liste', type: 'repeatable' },
        { key: 'absent', label: 'Absent', type: 'text' },
      ],
      { note: 'Valeur & test', suivi: true, liste: ['a', 'b'] },
    )
    expect(html).toContain('CHAMPS PERSONNALISÉS')
    expect(html).toContain('Note &lt;b&gt;')
    expect(html).toContain('Valeur &amp; test')
    expect(html).toContain('Oui')
    expect(html).toContain('a<br>b')
    expect(html).toContain('Absent')
    expect(generateCustomFieldsSectionHtml([], {})).toBe('')
    expect(generateCustomFieldsSectionHtml(undefined, {})).toBe('')
  })

  it('masque la section 7. DIABÈTE à l’export si showFicheDiabete=false', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRH_CARDIO')!
    const schema = buildVariantSchema(variant)
    const resolved = resolveClinicalFormSchema(schema)!
    const args: any[] = [
      {},
      { nom: 'Doe', prenom: 'Jane' },
      {},
      { name: 'Clinique' },
      null,
    ]
    const withDiabete = generateCrhDiabeteHtml(...args)
    const withoutDiabete = generateCrhDiabeteHtml(
      ...args,
      undefined,
      undefined,
      { showFicheDiabete: resolved!.hiddenTabs!.includes('ficheDiabete') ? false : true },
    )
    expect(withDiabete).toContain('7. DIABÈTE')
    expect(withoutDiabete).not.toContain('7. DIABÈTE')
    expect(withoutDiabete).toContain('11. ÉVOLUTION ET AVIS')
  })

  it('génère une page de garde harmonisée avec institution, titre et patient', () => {
    const cover = generateCoverPageHtml({
      title: 'COMPTE RENDU DE LABORATOIRE',
      subtitle: 'Biologie',
      reference: 'LAB-2026-001',
      patient: { nom: 'Doe', prenom: 'Jane', date_naissance: '1990-05-12', nip: 'NIP123' },
      hospital: { name: 'Clinique CDE', address: 'Conakry', phone: '620-000-000' },
      logo: null,
      practitioner: 'Dr Martin',
    })
    expect(cover).toContain('page-break-after: always')
    expect(cover).toContain('COMPTE RENDU DE LABORATOIRE')
    expect(cover).toContain('Jane DOE')
    expect(cover).toContain('NIP123')
    expect(cover).toContain('Clinique CDE')
    expect(cover).toContain('Dr Martin')
    expect(cover).toContain('Référence : LAB-2026-001')
  })

  it('insère la page de garde en tête du CRH uniquement quand demandé', () => {
    const args: any[] = [
      {},
      { nom: 'Doe', prenom: 'Jane' },
      {},
      { name: 'Clinique CDE' },
      null,
    ]
    const withoutCover = generateCrhDiabeteHtml(...args)
    expect(withoutCover).not.toContain('class="cde-cover"')
    const withCover = generateCrhDiabeteHtml(...args, undefined, undefined, { includeCoverPage: true })
    expect(withCover).toContain('class="cde-cover"')
    expect(withCover).toContain("COMPTE-RENDU D'HOSPITALISATION")
  })

  it('ajoute la page de garde au document clinique générique (CR Labo / CRHDJ)', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Compte rendu de laboratoire',
      formSchema: { version: 2, tabs: [{ key: 't', title: 'T', sections: [{ key: 's', title: 'S', fields: [{ key: 'conclusion', label: 'Conclusion', type: 'textarea' }] }] }], customFields: [] },
      formData: { conclusion: 'RAS' },
      patient: { nom: 'Doe', prenom: 'Jane' },
      hospital: { name: 'Clinique CDE' },
      logo: null,
      includeCoverPage: true,
    })
    expect(html).toContain('class="cde-cover"')
    expect(html).toContain('Compte rendu de laboratoire')
    expect(html).toContain('RAS')
    expect(html).toContain('@bottom-left')
  })

  it('récupère automatiquement le nom et prénom du patient dans le document générique (protocole sans champ identité)', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Protocole insulinothérapie LENTE',
      formSchema: { version: 2, tabs: [{ key: 't', title: 'Informations générales', sections: [{ key: 's', title: 'Informations générales', fields: [{ key: 'typeInsuline', label: 'Type d’insuline', type: 'text' }] }] }], customFields: [] },
      formData: { typeInsuline: 'LENTE' },
      patient: { nom: 'Doe', prenom: 'Jane' },
      hospital: { name: 'Clinique CDE' },
      logo: null,
    })
    expect(html).toContain('DOE Jane')
    expect(html).toContain('Protocole insulinothérapie LENTE')
    expect(html).not.toContain('Nom et Prénoms')
  })

  it('n’imprime pas les champs ni sections vides dans le document générique (protocole/ordonnance)', () => {
    const html = generateClinicalDocumentHtml({
      title: 'Protocole insulinothérapie LENTE',
      formSchema: {
        version: 2,
        tabs: [{
          key: 'protocole',
          title: 'Protocole',
          sections: [
            {
              key: 'grille',
              title: 'Grille',
              fields: [
                { key: 'facteurPonderation', label: 'Facteur de pondération', type: 'number' },
                { key: 'dose_0_0', label: 'Dose 0', type: 'number' },
                { key: 'dose_1_0', label: 'Dose 1', type: 'number' },
                { key: 'dose_2_0', label: 'Dose 2', type: 'number' },
              ],
            },
            {
              key: 'vide',
              title: 'Section vide',
              fields: [{ key: 'champVide', label: 'Champ vide', type: 'text' }],
            },
          ],
        }],
        customFields: [],
      },
      formData: { facteurPonderation: 0.01, dose_0_0: 10, dose_1_0: 10.01 },
      patient: { nom: 'Doe', prenom: 'Jane' },
      hospital: { name: 'Clinique CDE' },
      logo: null,
    })
    expect(html).toContain('Facteur de pondération')
    expect(html).toContain('10.01')
    expect(html).not.toContain('Dose 2')
    expect(html).not.toContain('Section vide')
  })

  it('génère le rapport d’activité (annuel + détail mensuel) pour PDF/impression', () => {
    const html = generateIndicateursReportHtml({
      hospital: { name: 'Clinique CDE', city: 'Conakry' },
      logo: null,
      fromYear: 2025,
      toYear: 2025,
      rows: [
        { annee: 2025, suivi_diabete_endocrino: 120, soins_ambulatoires: 80, total_activites: 500, moyenne_activites: 500 },
      ],
      totals: { suivi_diabete_endocrino: 120, soins_ambulatoires: 80, total_activites: 500, moyenne_activites: 500 },
      monthly: {
        annee: 2025,
        lignes: [
          { metric: 'soins_ambulatoires', mois: [10, 20, 30, 0, null, null, null, null, null, null, null, null], total: 60 },
        ],
        totaux_mois: [10, 20, 30, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        total: 60,
      },
      generatedAt: new Date('2026-01-15T10:00:00Z'),
    })
    expect(html).toContain('Rapport d’activité — Indicateurs')
    expect(html).toContain('Période : 2025')
    expect(html).toContain('Clinique CDE')
    expect(html).toContain('Suivi diabète / endocrino')
    expect(html).toContain('Détail mensuel — 2025')
    expect(html).toContain('Soins ambulatoires')
    expect(html).toContain('Total mensuel')
  })

  it('applique la charte PDF professionnelle (teal/doré) sans !important', () => {
    const args: any[] = [{}, { nom: 'Doe', prenom: 'Jane' }, {}, { name: 'Clinique CDE' }, null]
    const crh = generateCrhDiabeteHtml(...args)
    expect(crh).toContain('--pdf-primary: #0E6B6A')
    expect(crh).toContain('--pdf-accent: #C8A24A')
    expect(crh).not.toContain('!important')
    expect(crh).not.toContain('#1a3c6e')

    const generic = generateClinicalDocumentHtml({
      title: 'Compte rendu',
      formSchema: [
        { key: 'section_a', label: 'A', type: 'static', text: 'Section A' },
        { key: 'f1', label: 'Champ 1', type: 'text' },
        { key: 'section_b', label: 'B', type: 'static', text: 'Section B' },
        { key: 'f2', label: 'Champ 2', type: 'text' },
      ],
      formData: { f1: 'Valeur 1', f2: 'Valeur 2' },
      patient: { nom: 'Doe', prenom: 'Jane' },
      hospital: { name: 'Clinique CDE' },
      logo: null,
    })
    expect(generic).toContain('--pdf-primary: #0E6B6A')
    expect(generic).not.toContain('!important')
    // Chaque titre static ouvre une carte de section distincte
    expect(generic.match(/<div class="crh-section-title">Section A<\/div>/g)).toHaveLength(1)
    expect(generic.match(/<div class="crh-section-title">Section B<\/div>/g)).toHaveLength(1)
    expect(generic).toContain('Valeur 1')
    expect(generic).toContain('Valeur 2')
  })

  it('masque la section 11. ÉVOLUTION à l’export si showEvolution=false', () => {
    // Depuis la migration 142, plus aucune variante CRH/CRC ne masque
    // l'évolution : le drapeau est testé via un schéma dédié.
    const resolved = resolveClinicalFormSchema({ version: 2, hiddenTabs: ['evolution'] })!
    const args: any[] = [
      {},
      { nom: 'Doe', prenom: 'Jane' },
      {},
      { name: 'Clinique' },
      null,
    ]
    const html = generateCrhDiabeteHtml(
      ...args,
      undefined,
      undefined,
      { showFicheDiabete: !resolved!.hiddenTabs!.includes('ficheDiabete'), showEvolution: !resolved!.hiddenTabs!.includes('evolution') },
    )
    expect(html).toContain('7. DIABÈTE')
    expect(html).not.toContain('11. ÉVOLUTION ET AVIS')

    // Les variantes CRC gardent l'onglet évolution visible.
    const crcVariant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRC_CARDIO')!
    const crcResolved = resolveClinicalFormSchema(buildVariantSchema(crcVariant))!
    expect(crcResolved.hiddenTabs).not.toContain('evolution')
  })
})
