import { type Kysely, sql } from 'kysely'

/**
 * Migration 134 — Lot 1-bis : schémas v2 des formulaires dédiés restants.
 *
 * - `ORDONNANCE_LIBRE` : schéma dynamique (onglet Ordonnance → widget `ordonnance`).
 * - `CRC_OBESITE` / `CRC_GESTA` : schémas v2 « formulaire complet » rendus par
 *   le moteur dynamique via des widgets standalone qui enveloppent les
 *   composants existants (aucune duplication de logique métier, zéro régression).
 *
 * Les schémas ne sont seedés que si `form_schema` est vide/legacy ('[]', null…)
 * afin de ne jamais écraser une personnalisation administrateur.
 */

const SEEDED_SCHEMAS: Record<string, unknown> = {
  ORDONNANCE_LIBRE: {
    version: 2,
    tabs: [
      {
        key: 'ordonnance',
        title: 'Ordonnance',
        sections: [
          {
            key: 'ordonnanceSection',
            title: 'Ordonnance',
            widget: 'ordonnance',
            fields: [],
          },
        ],
      },
    ],
    customFields: [],
  },
  CRC_OBESITE: {
    version: 2,
    tabs: [
      {
        key: 'form',
        title: 'CRC Obésité',
        sections: [
          {
            key: 'crcObesiteSection',
            title: 'Formulaire',
            widget: 'CrcObesiteForm',
            fields: [],
          },
        ],
      },
    ],
    customFields: [],
  },
  CRC_GESTA: {
    version: 2,
    tabs: [
      {
        key: 'form',
        title: 'CRC Diabète gestationnel',
        sections: [
          {
            key: 'crcGestaSection',
            title: 'Formulaire',
            widget: 'CrcGestaForm',
            fields: [],
          },
        ],
      },
    ],
    customFields: [],
  },
}

function isEmptySchema(raw: unknown): boolean {
  if (raw == null) return true
  const value = typeof raw === 'string' ? raw.trim() : raw
  return value === '' || value === '[]' || value === 'null' || value === '{}'
}

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const [code, schema] of Object.entries(SEEDED_SCHEMAS)) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    const row = rows[0]
    if (!row) continue
    if (!isEmptySchema(row.form_schema)) continue // préserve une personnalisation
    await sql`
      UPDATE clinical_document_types SET form_schema = ${JSON.stringify(schema)} WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const [code, schema] of Object.entries(SEEDED_SCHEMAS)) {
    const seeded = JSON.stringify(schema)
    await sql`
      UPDATE clinical_document_types SET form_schema = '[]'
      WHERE code = ${code} AND form_schema = ${seeded}
    `.execute(db)
  }
}
