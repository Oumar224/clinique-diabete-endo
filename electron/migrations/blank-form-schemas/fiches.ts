import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

const OUI_NON = [
  { label: 'Oui', value: 'oui' },
  { label: 'Non', value: 'non' },
]
const CROIX = [
  { label: '0', value: '0' },
  { label: '1+', value: '1+' },
  { label: '2+', value: '2+' },
  { label: '3+', value: '3+' },
  { label: '4+', value: '4+' },
]

export const FICHE_PRATIQUE_HDJ_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 12 } },
        { key: 'prenom', label: 'Prénom', type: 'text', required: true, layout: { width: 12 } },
        { key: 'sexe', label: 'Sexe', type: 'select', options: [{ label: 'M', value: 'M' }, { label: 'F', value: 'F' }], layout: { width: 8 } },
        { key: 'age', label: 'Age', type: 'number', required: true, layout: { width: 8 } },
        { key: 'ageSecond', label: 'Age', type: 'number', layout: { width: 8 } },
        { key: 'residence', label: 'Résidence', type: 'text', layout: { width: 12 } },
        { key: 'tel', label: 'Tél', type: 'text', layout: { width: 12 } },
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'motif', label: 'Motif', type: 'select', options: [{ label: 'Diabète', value: 'diabete' }, { label: 'HTA', value: 'hta' }, { label: 'Autres', value: 'autres' }], layout: { width: 8 } },
        { key: 'poids', label: 'Poids (kg)', type: 'number', layout: { width: 8 } },
        { key: 'taille', label: 'Taille (cm)', type: 'number', layout: { width: 8 } },
        { key: 'imc', label: 'IMC', type: 'number', layout: { width: 8 } },
      ],
    },
    {
      key: 'holterGlycemique',
      title: 'Section A — Holter glycémique',
      fields: [1, 2, 3, 4].map((n) => ({
        key: `glycemie${n}`, label: `Glycémie ${n} (g/l)`, type: 'number' as const, layout: { width: 6 },
      })),
    },
    {
      key: 'holterTensionnel',
      title: 'Section B — Holter tensionnel',
      fields: [
        { key: 'taSystolique', label: 'TA systolique', type: 'number', layout: { width: 8 } },
        { key: 'taDiastolique', label: 'TA diastolique', type: 'number', layout: { width: 8 } },
        { key: 'fc', label: 'FC', type: 'number', layout: { width: 8 } },
      ],
    },
    {
      key: 'ips',
      title: 'Section C — IPS',
      fields: [
        { key: 'taBrasDroit', label: 'TA bras (droit)', type: 'number', layout: { width: 8 } },
        { key: 'taBrasGauche', label: 'TA bras (gauche)', type: 'number', layout: { width: 8 } },
        { key: 'taChevilleDroite', label: 'TA cheville (droite)', type: 'number', layout: { width: 8 } },
        { key: 'taChevilleGauche', label: 'TA cheville (gauche)', type: 'number', layout: { width: 8 } },
        { key: 'ipsDroit', label: 'IPS droit', type: 'number', layout: { width: 8 } },
        { key: 'ipsGauche', label: 'IPS gauche', type: 'number', layout: { width: 8 } },
        { key: 'aomiSuspect', label: 'AOMI suspect', type: 'select', options: OUI_NON, layout: { width: 8 } },
      ],
    },
    {
      key: 'ecg',
      title: 'Section D — ECG',
      fields: [
        { key: 'rythmeSinusal', label: 'Rythme sinusal', type: 'select', options: OUI_NON, layout: { width: 6 } },
        { key: 'fcEcg', label: 'Fc', type: 'number', layout: { width: 6 } },
        { key: 'troublesConduction', label: 'Troubles de conduction', type: 'select', options: OUI_NON, layout: { width: 6 } },
        { key: 'troublesRepolarisation', label: 'Troubles de repolarisation', type: 'select', options: OUI_NON, layout: { width: 6 } },
      ],
    },
    {
      key: 'hypotensionOrthostatique',
      title: "Section E — Test d'hypotension orthostatique",
      fields: [
        ...[
          ['allongée', 'Allongée'], ['assise', 'Assise'],
          ['debout1min', 'Debout 1 min'], ['debout3min', 'Debout 3 min'],
        ].flatMap(([slug, label]) => ([
          { key: `ho_${slug}_sys`, label: `${label} — TA systolic`, type: 'number' as const, layout: { width: 8 } },
          { key: `ho_${slug}_dia`, label: `${label} — TA diastolic`, type: 'number' as const, layout: { width: 8 } },
          { key: `ho_${slug}_fc`, label: `${label} — FC`, type: 'number' as const, layout: { width: 8 } },
        ])),
        { key: 'presenceHo', label: "Présence d'HO", type: 'select', options: OUI_NON, layout: { width: 8 } },
      ],
    },
    {
      key: 'bilanBiologique',
      title: 'Section F — Bilan sanguin / urinaire',
      fields: [{
        key: 'bilanStatique',
        label: 'Bilan (libellés figés)',
        type: 'static',
        text: 'Glycémie à jeun — HbA1c — Créatininémie — Urée — Ionogramme sanguin — NFS — Bilan lipidique — ECBU — Protéinurie — Glycosurie',
      }],
    },
    {
      key: 'commentaires',
      title: 'Commentaires',
      fields: [{ key: 'commentaires', label: 'Commentaires', type: 'textarea' }],
    },
    {
      key: 'prochainsRdv',
      title: 'Prochains RDV',
      fields: [
        { key: 'prochainRdv1', label: 'Prochain RDV 1', type: 'date', layout: { width: 12 } },
        { key: 'prochainRdv2', label: 'Prochain RDV 2', type: 'date', layout: { width: 12 } },
      ],
    },
  ],
}

function constantesFields(prefix: string, includeTaille: boolean): BlankFormFieldSchema[] {
  const base: BlankFormFieldSchema[] = [
    { key: `${prefix}.glycemie`, label: 'Glycémie', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.glycemieMoment`, label: 'Moment', type: 'select', options: [{ label: 'à jeun', value: 'a-jeun' }, { label: 'en PP', value: 'en-pp' }], layout: { width: 8 } },
    { key: `${prefix}.ta`, label: 'TA', type: 'text', layout: { width: 8 } },
    { key: `${prefix}.fc`, label: 'Fc', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.temperature`, label: 'Température', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.sao2`, label: 'SaO2', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.cetonemie`, label: 'Cétonémie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.cetonurie`, label: 'Cétonurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.glycosurie`, label: 'Glycosurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.proteinurie`, label: 'Protéinurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.leucocyturie`, label: 'Leucocyturie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.poids`, label: 'Poids', type: 'number', layout: { width: 8 } },
  ]
  if (includeTaille) {
    base.push({ key: `${prefix}.taille`, label: 'Taille', type: 'number', layout: { width: 8 } })
  }
  base.push({ key: `${prefix}.imc`, label: 'IMC', type: 'number', layout: { width: 8 } })
  return base
}

export const FICHE_REFERENCE_PATIENT_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'prenomsNom', label: 'Prénoms et Nom', type: 'text', required: true },
        { key: 'age', label: 'Age', type: 'number', required: true, layout: { width: 8 } },
        { key: 'profession', label: 'Profession', type: 'text', layout: { width: 8 } },
        { key: 'tel', label: 'Tél', type: 'text', layout: { width: 8 } },
        { key: 'adresse', label: 'Adresse', type: 'text', layout: { width: 12 } },
        { key: 'personneAContacter', label: 'Personne à contacter', type: 'text', layout: { width: 12 } },
        { key: 'quartier', label: 'Quartier', type: 'text', layout: { width: 8 } },
        { key: 'commune', label: 'Commune', type: 'text', layout: { width: 8 } },
      ],
    },
    {
      key: 'admission',
      title: 'Admission',
      fields: [
        { key: 'recuLe', label: 'Reçu le', type: 'date', layout: { width: 12 } },
        { key: 'recuHeure', label: 'Heure', type: 'text', layout: { width: 12 } },
        { key: 'symptomesAdmission', label: "Symptômes d'admission", type: 'textarea' },
        { key: 'evolution', label: 'Évolution', type: 'textarea' },
        { key: 'histoireMaladie', label: 'Histoire de la maladie', type: 'textarea' },
      ],
    },
    {
      key: 'constantesAdmission',
      title: 'Constantes — admission',
      fields: constantesFields('constantesAdmission', true),
    },
    {
      key: 'constantesReference',
      title: 'Constantes — référence',
      fields: constantesFields('constantesReference', false),
    },
    {
      key: 'suivi',
      title: 'Suivi',
      fields: [
        { key: 'traitementAnterieur', label: 'Traitement antérieur', type: 'textarea' },
        { key: 'comorbidites', label: 'Comorbidités', type: 'textarea' },
        { key: 'particularitesExamen', label: "Particularités de l'examen", type: 'textarea' },
        { key: 'hypothesesDiagnostiques', label: 'Hypothèses diagnostiques', type: 'textarea' },
        { key: 'resultatsExamensComplementaires', label: 'Résultats des examens complémentaires', type: 'textarea' },
        { key: 'traitementRecu', label: 'Traitement reçu', type: 'textarea' },
      ],
    },
    {
      key: 'reference',
      title: 'Référence',
      fields: [
        { key: 'motifReference', label: 'Motif de référence', type: 'textarea' },
        { key: 'serviceDestinataire', label: 'Service destinataire', type: 'text', layout: { width: 12 } },
        { key: 'hopitalClinique', label: 'Hôpital / Clinique', type: 'text', layout: { width: 12 } },
        { key: 'medecin', label: 'Médecin', type: 'text', layout: { width: 12 } },
      ],
    },
    {
      key: 'signature',
      title: 'Fait à Conakry',
      fields: [
        { key: 'faitAConakryLe', label: 'Fait à Conakry le', type: 'date', layout: { width: 12 } },
        { key: 'faitHeure', label: 'Heure', type: 'text', layout: { width: 12 } },
        { key: 'medecinGarde', label: 'Signature', type: 'static', text: 'Médecin du jour / de garde' },
      ],
    },
  ],
}
