import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

/** Literal decimal-comma glycemic ranges — configurable through the schema (G4). */
export const INSULINE_RANGES: string[] = [
  '<0,80', '0,80–1,00', '1,10–1,49', '1,50–1,99',
  '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
]
const REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner']

function buildSchema(typeInsuline: 'LENTE' | 'SEMI-LENTE'): FormSchema {
  const gridFields: BlankFormFieldSchema[] = [{
    key: 'grilleEntete', label: 'Grille', type: 'static',
    text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner',
  }]
  INSULINE_RANGES.forEach((range, i) => {
    gridFields.push({ key: `range_${i}`, label: range, type: 'static', text: range, layout: { width: 6 } })
    REPAS.forEach((repas, j) => {
      gridFields.push(i === INSULINE_RANGES.length - 1
        ? {
            key: `dose_${i}_${j}`,
            label: `${range} — ${repas}`,
            type: 'static',
            text: j === 0 ? 'Boire beaucoup d’eau et consulter' : '',
            layout: { width: 6 },
          }
        : {
            key: `dose_${i}_${j}`,
            label: `${range} — ${repas}`,
            type: 'number',
            layout: { width: 6 },
          })
    })
  })

  const basal: BlankFormFieldSchema[] = typeInsuline === 'LENTE'
    ? [{ key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } }]
    : [
        { key: 'insulatardMatin', label: 'Insulatard du matin', type: 'number', layout: { width: 12 } },
        { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } },
      ]

  return {
    sections: [
      {
        key: 'identite',
        title: 'Identité',
        fields: [
          { key: 'typeInsuline', label: 'Type d’insuline', type: 'select', defaultValue: typeInsuline,
            options: [{ label: 'LENTE', value: 'LENTE' }, { label: 'SEMI-LENTE', value: 'SEMI-LENTE' }],
            layout: { width: 8 } },
          { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
          { key: 'nomPrenoms', label: 'Nom et Prénoms', type: 'text', required: true, layout: { width: 8 } },
          { key: 'consignes', label: 'Consignes', type: 'static',
            text: 'Respecter les horaires de repas. Adapter les doses selon la glycémie mésurée. En cas de doute, contacter le médecin traitant.' },
        ],
      },
      { key: 'grille', title: 'Grille d’ajustement', fields: gridFields },
      { key: 'basal', title: 'Insulatard (basal)', fields: basal },
      {
        key: 'regles',
        title: 'Règles d’ajustement',
        fields: [{
          key: 'reglesStatiques', label: 'Règles', type: 'static',
          text: 'Ne jamais doubler une dose sans avis médical. Surveillance glycémique renforcée en cas d’hypoglycémie.',
        }],
      },
    ],
  }
}

export const PROTOCOLE_INSULINE_LENTE_SCHEMA: FormSchema = buildSchema('LENTE')
export const PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA: FormSchema = buildSchema('SEMI-LENTE')
