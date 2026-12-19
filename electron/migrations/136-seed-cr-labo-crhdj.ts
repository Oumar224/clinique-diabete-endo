import { type Kysely, sql } from 'kysely'

/**
 * Migration 136 — Lot 3 : types de documents « CR Labo » et « CRHDJ »
 * (compte rendu de laboratoire, compte rendu d'hospitalisation de jour)
 * avec schémas v2, rendus via le moteur dynamique et le gabarit PDF harmonisé
 * (page de garde + en-tête/pied).
 */

const SEEDS = [
  {
    id: 'c1000000-0000-4000-8400-000000000001',
    code: 'CR_LABO',
    label: 'Compte rendu de laboratoire',
    description: 'Compte rendu de résultats d’examens biologiques.',
    category: 'lab',
    contactTypes: ['consultation', 'hospitalisation'],
    schema: {
      version: 2,
      tabs: [
        {
          key: 'identite',
          title: 'Informations',
          sections: [
            {
              key: 'identiteSection',
              title: 'Patient & demande',
              fields: [
                { key: 'datePrelevement', label: 'Date de prélèvement', type: 'date' },
                { key: 'prescripteur', label: 'Prescripteur', type: 'text' },
                { key: 'examensDemandes', label: 'Examens demandés', type: 'textarea' },
              ],
            },
          ],
        },
        {
          key: 'resultats',
          title: 'Résultats',
          sections: [
            {
              key: 'resultatsSection',
              title: 'Résultats biologiques',
              fields: [
                {
                  key: 'resultats',
                  label: 'Résultats',
                  type: 'repeatable',
                  fields: [
                    { key: 'parametre', label: 'Paramètre', type: 'text' },
                    { key: 'resultat', label: 'Résultat', type: 'text' },
                    { key: 'unite', label: 'Unité', type: 'text' },
                    { key: 'reference', label: 'Valeurs de référence', type: 'text' },
                  ],
                },
              ],
            },
          ],
        },
        {
          key: 'conclusion',
          title: 'Conclusion',
          sections: [
            {
              key: 'conclusionSection',
              title: 'Conclusion',
              fields: [
                { key: 'conclusion', label: 'Conclusion', type: 'textarea' },
                { key: 'commentaire', label: 'Commentaire', type: 'textarea' },
              ],
            },
          ],
        },
      ],
      customFields: [],
    },
  },
  {
    id: 'c1000000-0000-4000-8400-000000000002',
    code: 'CR_HDJ',
    label: 'Compte rendu d’hospitalisation de jour',
    description: 'Compte rendu d’une prise en charge en hôpital de jour (examens, soins, suivi).',
    category: 'hospitalization',
    contactTypes: ['consultation', 'hospitalisation'],
    schema: {
      version: 2,
      tabs: [
        {
          key: 'identite',
          title: 'Séjour',
          sections: [
            {
              key: 'sejourSection',
              title: 'Séjour en hôpital de jour',
              fields: [
                { key: 'dateEntree', label: 'Date d’entrée', type: 'date' },
                { key: 'dateSortie', label: 'Date de sortie', type: 'date' },
                { key: 'motif', label: 'Motif de prise en charge', type: 'textarea' },
              ],
            },
          ],
        },
        {
          key: 'examens',
          title: 'Examens & soins',
          sections: [
            {
              key: 'examensSection',
              title: 'Actes et examens réalisés',
              fields: [
                {
                  key: 'actesRealises',
                  label: 'Actes réalisés',
                  type: 'repeatable',
                  fields: [
                    { key: 'designation', label: 'Désignation', type: 'text' },
                    { key: 'resultat', label: 'Résultat / observation', type: 'textarea' },
                  ],
                },
                { key: 'traitements', label: 'Traitements administrés', type: 'textarea' },
              ],
            },
          ],
        },
        {
          key: 'conclusion',
          title: 'Conclusion & suivi',
          sections: [
            {
              key: 'conclusionSection',
              title: 'Conclusion',
              fields: [
                { key: 'conclusion', label: 'Conclusion', type: 'textarea' },
                { key: 'recommandations', label: 'Recommandations / traitement de sortie', type: 'textarea' },
                { key: 'suivi', label: 'Suivi prévu', type: 'text' },
              ],
            },
          ],
        },
      ],
      customFields: [],
    },
  },
] as const

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const seed of SEEDS) {
    await sql`
      INSERT OR IGNORE INTO clinical_document_types
        (id, code, label, description, form_schema, category, is_active, contact_types, service_ids, created_at)
      VALUES
        (${seed.id}, ${seed.code}, ${seed.label}, ${seed.description},
         ${JSON.stringify(seed.schema)}, ${seed.category}, 1,
         ${JSON.stringify(seed.contactTypes)}, '[]', datetime('now'))
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const seed of SEEDS) {
    await sql`DELETE FROM clinical_document_types WHERE code = ${seed.code}`.execute(db)
  }
}
