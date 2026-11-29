import type { FormSchema } from '../../dto/blank-form.dto'

const SIGNATURE = {
  key: 'signatureBloc',
  label: 'Signature',
  type: 'static' as const,
  text: 'Le Médecin\nDr BAH Elhadj Zainoul — Clinique Diabète & Endocrinologie, Conakry',
}

export const LETTRE_BILAN_OPH_CARDIO_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'civilite', label: 'Mr/Mme', type: 'select', options: [{ label: 'Mr', value: 'Mr' }, { label: 'Mme', value: 'Mme' }], layout: { width: 8 } },
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
      ],
    },
    {
      key: 'bilans',
      title: 'Bilans',
      fields: [
        { key: 'bilansCoches', label: 'Bilans', type: 'checkbox', options: [
          { label: 'Bilan Ophtalmologique', value: 'bilanOphtalmologique' },
          { label: 'Bilan Cardiologique', value: 'bilanCardiologique' },
        ] },
        { key: 'hba1c', label: 'HbA1c (%)', type: 'number', layout: { width: 12 } },
        { key: 'dateRealisee', label: 'Date réalisée', type: 'date', layout: { width: 12 } },
      ],
    },
    {
      key: 'corps',
      title: 'Corps de la lettre',
      fields: [{
        key: 'corpsStatique',
        label: 'Texte institutionnel',
        type: 'static',
        text: "Nous vous adressons ci-joint les résultats du bilan réalisé dans notre clinique. Les conclusions et recommandations figurent dans les documents joints. Nous vous prions d'agréer, Monsieur/Madame, l'expression de nos salutations distinguées.",
      }],
    },
    { key: 'signature', title: 'Signature', fields: [SIGNATURE] },
  ],
}

export const LETTRE_DEMANDE_AVIS_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
        { key: 'diabeteType', label: 'Diabétique de type', type: 'select', options: [
          { label: 'Type 1', value: 'type1' },
          { label: 'Type 2', value: 'type2' },
          { label: 'Autre', value: 'autre' },
        ], layout: { width: 8 } },
      ],
    },
    {
      key: 'objet',
      title: 'Objet de la demande',
      fields: [
        { key: 'nature', label: 'Nature', type: 'checkbox', options: [
          { label: 'Consultation', value: 'consultation' },
          { label: 'Bilan', value: 'bilan' },
          { label: 'Suivi', value: 'suivi' },
        ] },
        { key: 'motifs', label: 'Motif(s)', type: 'textarea', required: true },
      ],
    },
    {
      key: 'cloture',
      title: 'Formule de clôture',
      fields: [{
        key: 'clotureStatique',
        label: 'Formule',
        type: 'static',
        text: "Nous vous remercions de bien vouloir nous faire parvenir votre avis. Nous vous prions d'agréer l'expression de nos salutations distinguées.",
      }],
    },
    { key: 'signature', title: 'Signature', fields: [SIGNATURE] },
  ],
}
