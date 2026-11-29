import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

const RANGES_GROUPS = ['<0,80', '0,80–1,29', '1,30–1,79', '1,80–2,29', '2,30–2,79', '2,80–3,29', '>3,30']
const REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner']

function grilleInsulineGroupes(): BlankFormFieldSchema[] {
  const fields: BlankFormFieldSchema[] = [{
    key: 'grilleEntete', label: 'Protocole insulinothérapie', type: 'static',
    text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner',
  }]
  RANGES_GROUPS.forEach((range, i) => {
    fields.push({ key: `grille_${i}_range`, label: range, type: 'static', text: range, layout: { width: 6 } })
    REPAS.forEach((repas, j) => {
      fields.push({
        key: `grille_${i}_${j}`, label: `${range} — ${repas}`, type: 'number', layout: { width: 6 },
      })
    })
  })
  fields.push({
    key: 'grilleFin', label: 'Consigne', type: 'static',
    text: 'boire beaucoup d’eau et consulter',
  })
  return fields
}

export const ORDO_GROUPES_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'nomPatient', label: 'Nom du patient', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
        { key: 'typeDocument', label: 'Type de document', type: 'select', options: [
          { label: 'Ordonnance', value: 'ordonnance' },
          { label: "Lettre d'adressage", value: 'lettreAdressage' },
          { label: 'Protocole insulinothérapie', value: 'protocoleInsulinotherapie' },
        ] },
      ],
    },
    {
      key: 'medicaments',
      title: 'Groupes de médicaments',
      fields: [{
        key: 'groupesMedicaments',
        label: 'Médicaments',
        type: 'repeatable',
        fields: [
          { key: 'medicament', label: 'Médicament + Dosage', type: 'text', layout: { width: 12 } },
          { key: 'posologie', label: 'Posologie', type: 'text', layout: { width: 12 } },
        ],
      }],
    },
    {
      key: 'quantites',
      title: 'Groupes de quantités',
      fields: [{
        key: 'groupesQuantites',
        label: 'Quantités',
        type: 'repeatable',
        fields: [
          { key: 'duree', label: 'Durée', type: 'number', layout: { width: 12 } },
          { key: 'unite', label: 'Unité', type: 'text', layout: { width: 12 } },
        ],
      }],
    },
    {
      key: 'protocoleInsulinotherapie',
      title: 'Protocole insulinothérapie (optionnel)',
      fields: grilleInsulineGroupes(),
    },
    {
      key: 'insulatard',
      title: 'INSULATARD',
      fields: [
        { key: 'insulatardMatin', label: 'Insulatard matin', type: 'number', layout: { width: 12 } },
        { key: 'insulatardSoir', label: 'Insulatard soir', type: 'number', layout: { width: 12 } },
      ],
    },
  ],
}

export const ORDO_SORTIE_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'patient', label: 'Patient', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', layout: { width: 8 } },
        { key: 'corps', label: 'Corps', type: 'textarea' },
      ],
    },
    {
      key: 'listes',
      title: 'Listes',
      fields: [
        { key: 'medicaments', label: 'Médicaments', type: 'repeatable', fields: [
          { key: 'designation', label: 'Désignation', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Quantité', type: 'text', layout: { width: 12 } },
        ] },
        { key: 'examens', label: 'Examens', type: 'repeatable', fields: [
          { key: 'designation', label: 'Examen', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Détail', type: 'text', layout: { width: 12 } },
        ] },
        { key: 'fournitures', label: 'Fournitures', type: 'repeatable', fields: [
          { key: 'designation', label: 'Fourniture', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Quantité', type: 'text', layout: { width: 12 } },
        ] },
      ],
    },
    {
      key: 'suivi',
      title: 'Suivi',
      fields: [
        { key: 'envoyerBilanA', label: 'Envoyer le bilan à', type: 'text', placeholder: 'adresse email' },
        { key: 'protocolePlaie', label: 'Protocole de soins de plaie', type: 'select', options: [
          { label: 'Pansement simple — nettoyage à l’eau savonneuse', value: 'pansement-simple' },
          { label: 'Pansement avec antiseptique — compression légère', value: 'pansement-antiseptique' },
          { label: 'Plaie infectée — avis chirurgical', value: 'avis-chirurgical' },
        ] },
      ],
    },
    {
      key: 'signature',
      title: 'Signature',
      fields: [{
        key: 'signatureBloc', label: 'Signature', type: 'static',
        text: 'Le Médecin\nDr BAH Elhadj Zainoul — Clinique Diabète & Endocrinologie, Conakry',
      }],
    },
  ],
}
