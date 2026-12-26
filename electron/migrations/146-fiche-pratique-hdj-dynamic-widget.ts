import { type Kysely, sql } from 'kysely'

/**
 * Migration 146 — Fiche pratique HDJ : formulaire dynamique dédié (widget standalone).
 *
 * Le schéma legacy plat de `fiche-pratique-hdj` est remplacé par un schéma v2
 * qui délègue tout le rendu/logiciel au composant FichePratiqueHdjForm
 * (multi-TA, moyennes, IPS/HO automatiques, commentaires formatés, dernier bilan
 * sanguin, courbes). Les documents existants gardent leurs clés form_data.
 */
const CODE = 'fiche-pratique-hdj'
const HDJ_FORM_SCHEMA = {
  version: 2,
  tabs: [
    {
      key: 'fichePratiqueHdj',
      title: 'Fiche pratique HDJ',
      sections: [{
        key: 'fichePratiqueHdjSection',
        title: 'Fiche pratique HDJ',
        widget: 'FichePratiqueHdjForm',
        fields: [],
      }],
    },
  ],
  customFields: [],
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const serialized = JSON.stringify(HDJ_FORM_SCHEMA)
  await sql`
    UPDATE clinical_document_types SET form_schema = ${serialized} WHERE code = ${CODE}
  `.execute(db)
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // Le schéma legacy n'est pas restauré (les données des documents restent intactes).
}

