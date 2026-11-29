import { describe, it, expect } from 'vitest'
import { generateBlankFormHtml, generateClinicalDocumentHtml } from '../../export-templates'
import { PROTOCOLE_INSULINE_LENTE_SCHEMA } from '../../migrations/blank-form-schemas/protocoles'
import type { FormSchema } from '../../dto/blank-form.dto'

const hospital = { name: 'Clinique Diabète & Endocrinologie', address: 'Conakry', city: 'Conakry', phone: '+224' }
const patient = { nom: 'DOE', prenom: 'John', date_naissance: '1990-01-01' }
const enrichedPatient = { ...patient, nip: 'IPP-12345', adresse: 'Tombolia, Conakry' }

function template(schema: FormSchema, category: any = 'lettre', code = 'lettre-demande-avis') {
  return {
    id: 'tpl-1', code, label: 'Formulaire test', description: null,
    category, formSchema: schema, active: true,
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  }
}

const SOURCE_FOOTER_ESCAPED = "Clinique Diabète &amp; Endocrinologie. Guinée &gt;&gt; Conakry &gt;&gt; Tombolia &gt;&gt; Rond Point T5 &gt;&gt; Carrefour dennaboodji, derrière l'usine de tôle, en face de la mosquée Kegnekoo"
const CONFIGURED_FOOTER = 'Clinique Diabète &amp; Endocrinologie &gt;&gt; Conakry'
const TEST_HOSPITAL = { name: 'Clinique Test', address: 'Tombolia, Rond Point T5', city: 'Conakry' }
const TEST_FOOTER = 'Clinique Test &gt;&gt; Conakry &gt;&gt; Tombolia, Rond Point T5'

describe('generateBlankFormHtml', () => {
  const schema: FormSchema = { sections: [
    { key: 'identite', title: 'Identité', fields: [
      { key: 'nom', label: 'Nom', type: 'text' },
      { key: 'motifs', label: 'Motif(s)', type: 'textarea' },
      { key: 'nature', label: 'Nature', type: 'checkbox', options: [{ label: 'Consultation', value: 'consultation' }] },
      { key: 'consigne', label: 'Consigne', type: 'static', text: 'Boire beaucoup d’eau' },
      { key: 'traitements', label: 'Traitements', type: 'repeatable', fields: [{ key: 'designation', label: 'Désignation', type: 'text' }] },
    ] },
  ] }

  it('renders the generic clinical header with the institution identity', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    expect(html).toContain('<div class="crh-hdr">')
    expect(html).toContain('<div class="crh-hdr-left">')
    expect(html).toContain('<div class="crh-hdr-right">')
    expect(html).toContain('RÉPUBLIQUE DE GUINÉE')
    expect(html).toContain('Travail — Justice — Solidarité')
    expect(html).toContain('✶ ✶ ✶')
    expect(html).toContain('<div class="inst-name">Clinique Diabète &amp; Endocrinologie</div>')
    expect(html).toContain('Conakry')

    const fallback = generateBlankFormHtml(template(schema), {}, patient, {}, null)
    expect(fallback).toContain('<div class="inst-name">Établissement de Santé</div>')
  })

  it('renders patient identity, address, birth date and IPP in the clinical header', () => {
    const html = generateBlankFormHtml(template(schema), {}, enrichedPatient, hospital, null)
    expect(html).toContain('<div class="pat-name">DOE John</div>')
    expect(html).toContain('<div class="pat-addr">Tombolia, Conakry</div>')
    expect(html).toContain('Né(e) le : 01/01/1990')
    expect(html).toContain('<div class="pat-meta">IPP : IPP-12345</div>')
  })

  it('drops the source-PDF letterhead markers', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    expect(html).not.toContain('bf-letterhead')
    expect(html).not.toContain('bf-lh-')
    expect(html).not.toContain('Adresses</div>')
    expect(html).not.toContain('Arrêté de Création')
    expect(html).not.toContain('Site internet :')
    expect(html).not.toContain('Réf :')
    expect(html).not.toContain('Éditée le')
    expect(html).not.toContain('Document généré par CDE')
  })

  it('renders the configured hospital address under a thin green rule', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    expect(html).toContain(CONFIGURED_FOOTER)
    expect(html).not.toContain(SOURCE_FOOTER_ESCAPED)
    expect(html).toMatch(/\.bf-footer-rule\s*\{[^}]*border-top:\s*1px solid #1a7a4c/)
  })

  it('builds the footer address from configured hospital fields', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, TEST_HOSPITAL, null)
    expect(html).toContain(TEST_FOOTER)
    expect(html).not.toContain('Kegnekoo')
    expect(html).not.toContain(SOURCE_FOOTER_ESCAPED)
  })

  it('de-duplicates the city in the footer when the address already contains it', () => {
    const html = generateBlankFormHtml(
      template(schema), {}, patient,
      { name: 'Clinique Test', address: 'Conakry, République de Guinée', city: 'Conakry' }, null,
    )
    expect(html).toContain('Clinique Test &gt;&gt; Conakry, République de Guinée')
    expect(html).not.toContain('Conakry &gt;&gt; Conakry')
  })

  it('falls back to the legacy source address when no hospital fields are configured', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, {}, null)
    expect(html).toContain(SOURCE_FOOTER_ESCAPED)
  })

  it('escapes configured hospital values in the footer', () => {
    const html = generateBlankFormHtml(
      template(schema), {}, patient,
      { name: '<script>Clinique</script>', address: 'Tombolia', city: 'Conakry' }, null,
    )
    expect(html).toContain('&lt;script&gt;Clinique&lt;/script&gt;')
    expect(html).not.toContain('<script>Clinique</script>')
  })

  it('renders a supplied data-URL logo using the clinical logo markup and escapes it', () => {
    const withLogo = generateBlankFormHtml(
      template(schema), {}, patient, hospital, 'data:image/png;base64,AAAA',
    )
    expect(withLogo).toContain('src="data:image/png;base64,AAAA"')
    expect(withLogo).toContain('style="height:48px;width:auto;margin:0 0 6px;flex-shrink:0;"')
    expect(withLogo).toContain('alt="Logo établissement"')

    const evilLogo = generateBlankFormHtml(
      template(schema), {}, patient, hospital, '"><script>alert(1)</script>',
    )
    expect(evilLogo).not.toContain('<script>alert(1)</script>')
  })

  it('uses code-specific titles in the clinical title block with a label fallback', () => {
    const cases: Array<[string, string]> = [
      ['fiche-pratique-hdj', "Compte rendu d'hôpital de jour"],
      ['fiche-reference-patient', 'Fiche de référence de patient'],
      ['lettre-bilan-oph-cardio', "Lettre d'adressage"],
      ['lettre-demande-avis', "Lettre adressage/demande d'avis"],
      ['ordo-groupes', 'ORDONNANCE MÉDICALE'],
      ['ordo-sortie', 'ORDONNANCE MÉDICALE'],
      ['protocole-insuline-lente', "Protocole d'insulinothérapie"],
      ['protocole-insuline-semi-lente', "Protocole d'insulinothérapie"],
    ]
    for (const [code, title] of cases) {
      const html = generateBlankFormHtml(template(schema, 'lettre', code), {}, patient, hospital, null)
      expect(html).toContain(`<div class="crh-title">${title}</div>`)
    }
    const fallback = generateBlankFormHtml(template(schema, 'lettre', 'custom-code'), {}, patient, hospital, null)
    expect(fallback).toContain('<div class="crh-title">Formulaire test</div>')
    expect(htmlTitleCss(fallback)).toBe(true)
  })

  it('renders the clinical title block with the Édité le subtitle', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    expect(html).toContain('<div class="crh-title-block">')
    expect(html).toContain('<div class="crh-subtitle">Édité le ')
    expect(html).toMatch(/\.crh-title-block\s*\{[^}]*border-top:\s*2px solid #1a3c6e[^}]*border-bottom:\s*2px solid #1a3c6e/)
  })

  it('uses a right-aligned signature variant keyed by template code', () => {
    const render = (code: string, category = 'lettre', signedAt?: string) =>
      generateBlankFormHtml(template(schema, category, code), {}, patient, hospital, null, signedAt)

    expect(render('fiche-pratique-hdj', 'fiche')).not.toContain('<div class="bf-signature">')

    const lettre = render('lettre-bilan-oph-cardio')
    expect(lettre).toContain('Dr BAH Elhadj Zainoul,')
    expect(lettre).toContain('Endocrinologue')
    expect(lettre).not.toContain('Spécialiste en Endocrinologie-Diabétologie-Nutrition')

    const avis = render('lettre-demande-avis')
    expect(avis).toContain('Dr BAH Elhadj Zainoul,')
    expect(avis).toContain('Endocrinologue')

    const ordo = render('ordo-sortie', 'ordonnance', '2026-11-28T10:00:00.000Z')
    expect(ordo).toContain('Conakry, le 28/11/2026')
    expect(ordo).toContain('Dr BAH Elhadj Zainoul</div>')
    expect(ordo).toContain('Spécialiste en Endocrinologie-Diabétologie-Nutrition')

    const reference = render('fiche-reference-patient', 'fiche')
    expect(reference).toContain('Fait à Conakry, le ____/____/202__')
    expect(reference).toContain('À ___H ___ min')
    expect(reference).toContain('Le Médecin du jour/de garde')
    expect(reference).toMatch(/\.bf-signature-emph\s*\{[^}]*font-weight:\s*700[^}]*text-decoration:\s*underline/)

    const protocole = render('protocole-insuline-lente', 'protocole')
    expect(protocole).toContain('Dr BAH Elhadj Zainoul')
    expect(protocole).not.toContain('Dr BAH Elhadj Zainoul,')
    expect(protocole).toContain('Endocrinologue')
    expect(htmlSignatureCss(protocole)).toBe(true)
  })

  it('escapes every user-entered value', () => {
    const html = generateBlankFormHtml(
      template(schema), { nom: '<script>alert(1)</script>' }, patient, hospital, null,
    )
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  it('renders checkbox option labels, static text and repeatable rows', () => {
    const html = generateBlankFormHtml(template(schema), {
      nature: ['consultation'],
      traitements: [{ designation: 'Paracétamol' }],
    }, patient, hospital, null)
    expect(html).toContain('Consultation')
    expect(html).toContain('Boire beaucoup d’eau')
    expect(html).toContain('Paracétamol')
  })

  it('renders the 8 glycemic ranges and 24 dose cells of the insulin grid', () => {
    const html = generateBlankFormHtml(
      template(PROTOCOLE_INSULINE_LENTE_SCHEMA, 'protocole', 'protocole-insuline-lente'),
      {}, patient, hospital, null,
    )
    expect(html).toContain('&lt;0,80')
    expect(html).toContain('3,50–4,00')
    expect(html.match(/data-key="dose_\d+_\d+"/g) ?? []).toHaveLength(24)
    expect(html).toContain('Boire beaucoup d’eau et consulter')
  })

  it('always uses A4 portrait, including ordonnances and protocoles', () => {
    for (const [code, category] of [
      ['lettre-demande-avis', 'lettre'],
      ['ordo-sortie', 'ordonnance'],
      ['protocole-insuline-lente', 'protocole'],
    ]) {
      const html = generateBlankFormHtml(template(schema, category, code), {}, patient, hospital, null)
      expect(html).toContain('size: A4 portrait')
      expect(html).not.toContain('size: A4 landscape')
    }
  })

  it('handles signedAt dates safely (malformed fallback and ISO formatting)', () => {
    const malformed = generateBlankFormHtml(
      template(schema, 'ordonnance', 'ordo-sortie'), {}, patient, hospital, null, 'not-a-date',
    )
    expect(malformed).not.toContain('Invalid Date')

    const iso = generateBlankFormHtml(
      template(schema, 'ordonnance', 'ordo-sortie'), {}, patient, hospital, null,
      '2026-11-28T10:00:00.000Z',
    )
    expect(iso).toContain('28/11/2026')
  })

  it('gives static grid cells flex sizing guards', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    const staticRule = html.match(/\.bf-static\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(staticRule).toMatch(/box-sizing:\s*border-box/)
    expect(staticRule).toMatch(/min-width:\s*0/)
  })

  it('uses exactly the same clinical header fragment as generateClinicalDocumentHtml', () => {
    const clinical = generateClinicalDocumentHtml({
      title: 'Titre clinique',
      formSchema: [],
      formData: {},
      patient: enrichedPatient,
      hospital,
      logo: 'data:image/png;base64,AAAA',
    })
    const blank = generateBlankFormHtml(
      template(schema), {}, enrichedPatient, hospital, 'data:image/png;base64,AAAA',
    )
    const headerFragment = (html: string) =>
      html.slice(
        html.indexOf('<div class="crh-hdr">'),
        html.indexOf('<div class="crh-title-block">'),
      )
    expect(headerFragment(blank)).toBe(headerFragment(clinical))
  })
})

function htmlTitleCss(html: string): boolean {
  return /\.crh-title\s*\{[^}]*font-size:\s*14pt[^}]*font-weight:\s*700[^}]*color:\s*#1a3c6e/.test(html)
}

function htmlSignatureCss(html: string): boolean {
  return /\.bf-signature\s*\{[^}]*text-align:\s*right/.test(html)
}

describe('source-shaped blank form bodies', () => {
  const bodySchema: FormSchema = { sections: [{ key: 'extra', fields: [] }] }
  const categoryByCode: Record<string, string> = {
    'fiche-reference-patient': 'fiche',
    'fiche-pratique-hdj': 'fiche',
    'lettre-bilan-oph-cardio': 'lettre',
    'lettre-demande-avis': 'lettre',
    'ordo-groupes': 'ordonnance',
    'ordo-sortie': 'ordonnance',
    'protocole-insuline-lente': 'protocole',
    'protocole-insuline-semi-lente': 'protocole',
  }
  const render = (code: string, data: Record<string, unknown> = {}) => generateBlankFormHtml(
    template(bodySchema, categoryByCode[code] ?? 'lettre', code), data, patient, hospital, null,
  )

  it('renders the dense inline fiche de référence patient body', () => {
    const html = render('fiche-reference-patient', {
      prenomsNom: 'BARRY Mamadou', age: 73, profession: 'Enseignant',
      adresse: 'Tombolia', personneAContacter: 'Mme Barry', quartier: 'T5', commune: 'Tombolia', tel: '622',
      recuLe: '2026-09-05', recuHeure: '10H 30',
      symptomesAdmission: 'Hyperglycémie', evolution: 'Amélioration', histoireMaladie: 'Diabète depuis 5 ans',
      'constantesAdmission.glycemie': 2.4, 'constantesReference.glycemie': 1.1,
      traitementAnterieur: 'Metformine', comorbidites: 'HTA', particularitesExamen: 'Pied gauche',
      hypothesesDiagnostiques: 'Diabète type 2', resultatsExamensComplementaires: 'HbA1c 9%',
      traitementRecu: 'Insuline', motifReference: 'Bilan cardio', serviceDestinataire: 'Cardiologie',
      hopitalClinique: 'Conakry', medecin: 'Dr Diallo',
    })
    expect(html).toContain('Prénoms et Nom')
    expect(html).toContain('BARRY Mamadou')
    expect(html).toContain('Profession')
    expect(html).toContain('Adresse de résidence')
    expect(html).toContain('Personne S/C')
    expect(html).toContain("Paramètres à l'admission")
    expect(html).toContain('Paramètres de référence')
    expect(html).toContain('Taille')
    expect(html).toContain('Médecin à qui s’adresser')
    expect(html).toContain('bf-rule-line')
    expect(html).not.toContain('<section class="bf-section">')
  })

  it('renders the bilan oph & cardio letter body verbatim', () => {
    const html = render('lettre-bilan-oph-cardio', {
      civilite: 'Mme', nom: 'CAMARA Mariam', age: 39,
      bilansCoches: ['bilanOphtalmologique'], hba1c: 8.4, dateRealisee: '2026-09-06',
    })
    expect(html).toContain('Cher confrère/consoeur.')
    expect(html).toContain('CAMARA Mariam')
    expect(html).toContain('/__/Ophtalmologique,')
    expect(html).toContain('/__/Cardiologique,')
    expect(html).toContain('dans le cadre du suivi de son diabète')
    expect(html).toContain('HbA1c')
    expect(html).toContain('Ci-joint son dernier bilan de suivi.')
    expect(html).toContain('Merci pour le retour que vous nous ferez.')
  })

  it('renders the demande d’avis letter body with motif ruled line', () => {
    const html = render('lettre-demande-avis', {
      nom: 'DIALLO Mamadou', age: 42, diabeteType: 'Type 2',
      nature: ['consultation'], motifs: 'Nécrose des hanches',
    })
    expect(html).toContain('Cher confrère/consoeur.')
    expect(html).toContain('DIALLO Mamadou')
    expect(html).toContain('diabétique de type')
    expect(html).toContain('consultation/bilan/suivi')
    expect(html).toContain('Motif(s)')
    expect(html).toContain('Nécrose des hanches')
    expect(html).toContain('Nous vous remercions')
  })

  it('renders numbered medication groups, dashed separators and quantities for ordo-groupes', () => {
    const html = render('ordo-groupes', {
      nomPatient: 'CAMARA Sogbè', age: 58,
      groupesMedicaments: [
        { medicament: 'INSULINE ISULATARD', posologie: 'Selon protocole remis au patient' },
        { medicament: 'GLYFERON 1000 mg', posologie: '1 cp matin et soir' },
        { medicament: 'ATORVASTATINE 20 mg', posologie: '1 cp le soir' },
      ],
      groupesQuantites: [{ duree: 3, unite: 'mois' }],
      insulatardMatin: 12, insulatardSoir: 14,
    })
    expect(html).toContain('Conakry, le')
    expect(html).toContain('CAMARA Sogbè')
    expect(html).toContain('CAMARA Sogbè, <span class="bf-rv" data-key="age">58</span> ans')
    expect(html).toContain('bf-ordo-patient')
    expect(html).toContain('INSULINE ISULATARD')
    expect(html).toContain('GLYFERON 1000 mg')
    expect(html).toContain('1.')
    expect(html).toContain('Quantité suffisante pour 3 mois')
    expect(html).toContain('bf-ordo-sep')
    expect(html).toContain('data-key="medicament"')
    expect(html).toContain('UI le matin')
  })

  it('renders the ordo-sortie section heading, motif, lists and wound-care steps', () => {
    const html = render('ordo-sortie', {
      patient: 'BARRY Mamadou Ciré', age: 73,
      titre: 'Radiographie du pied gauche',
      corps: "Recherche d'ostéite en regard de la plaie talonnière gauche",
      medicaments: [{ designation: 'Amoxicilline', quantite: '1 g matin et soir' }],
      examens: [{ designation: 'Radiographie', quantite: 'pied gauche' }],
      fournitures: [{ designation: 'Pansements', quantite: '10' }],
      envoyerBilanA: 'cde@example.com', protocolePlaie: 'pansement-simple',
    })
    expect(html).toContain('Conakry, le')
    expect(html).toContain('BARRY Mamadou Ciré')
    expect(html).toContain('BARRY Mamadou Ciré, <span class="bf-rv" data-key="age">73</span> ans')
    expect(html).toContain('Radiographie du pied gauche')
    expect(html).toContain('Motif :')
    expect(html).toContain("Recherche d'ostéite")
    expect(html).toContain('Amoxicilline')
    expect(html).toContain('Pansements')
    expect(html).toContain('Envoyer le bilan à')
    expect(html).toContain('cde@example.com')
    expect(html).toContain('nettoyage')
  })

  it('renders the fiche pratique HDJ identity and lettered A–F tables', () => {
    const html = render('fiche-pratique-hdj', {
      nom: 'DOE', prenom: 'John', sexe: 'M', age: 34, residence: 'Conakry', tel: '123',
      date: '2026-09-25', motif: 'diabete', poids: 70, taille: 1.75, imc: 22.8,
      glycemie1: 1.1, glycemie2: 1.4, glycemie3: 1.2, glycemie4: 1.3,
    })
    expect(html).toContain('Nom')
    expect(html).toContain('Prénom')
    expect(html).toContain('/__/M')
    expect(html).toContain('/__/F')
    expect(html).toContain('/__/Diabète')
    expect(html).toContain('A. Holter glycémique')
    expect(html).toContain('B. Holter tensionnel')
    expect(html).toContain('C. Indice de pression systolique')
    expect(html).toContain('D. Électrocardiogramme')
    expect(html).toContain("E. Test d'hypotension orthostatique")
    expect(html).toContain('F. Bilan sanguin et urinaire')
    expect(html).toContain('cf fiches jointes')
    expect(html).toContain('Commentaires')
    expect(html).toContain('Les prochains RDV')
    expect(html).toContain('bf-hdj-table')
  })

  it.each([
    ['protocole-insuline-lente', 'Insuline lente'],
    ['protocole-insuline-semi-lente', 'INSULATARD'],
  ])('renders the source insulin protocol body for %s', (code, basalText) => {
    const html = render(code, { nomPrenoms: 'DOE John', date: '2026-09-06' })
    expect(html).toContain('Lisez ci-dessous attentivement')
    expect(html).toContain('Actrapid')
    expect(html).toContain('Glycémie mésurée')
    expect(html).toContain('&lt;0,80')
    expect(html).toContain('3,50–4,00')
    expect(html.match(/data-key="dose_\d+_\d+"/g) ?? []).toHaveLength(24)
    expect(html).toContain('Boire beaucoup d’eau et consulter')
    expect(html).toContain(basalText)
    expect(html).toMatch(/\.bf-proto-rules[^{]*\{[^}]*font-style:\s*italic/)
    expect(html).not.toContain('<section class="bf-section">')
  })

  it('keeps the generic schema-driven body as fallback for admin-created templates', () => {
    const html = render('custom-code')
    expect(html).toContain('<section class="bf-section">')
  })

  it('pins the footer to the page bottom and keeps its address on one line', () => {
    const html = render('lettre-bilan-oph-cardio')
    expect(html).toContain('<div class="bf-page">')
    expect(html).toMatch(/\.bf-page\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column[^}]*min-height:\s*261mm/)
    expect(html).toMatch(/\.bf-footer\s*\{[^}]*margin-top:\s*auto[^}]*font-size:\s*6pt[^}]*white-space:\s*nowrap/)
    expect(html).toMatch(/\.bf-footer-rule\s*\{[^}]*border-top:\s*1px solid #1a7a4c/)
    expect(html).toContain(CONFIGURED_FOOTER)
    expect(html).not.toContain('body > *')
  })
})
