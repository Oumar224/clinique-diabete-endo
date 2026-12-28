import { type Kysely, sql } from 'kysely'

/**
 * Migration 151 — Renommage des libellés de base CRH/CRC diabète :
 *  - CRH_DIABETE : « Compte-Rendu d’Hospitalisation — Diabéto »
 *  - CRC_DIABETE : « Compte Rendu de Consultation — Diabéto »
 */
const LABELS = [
  { code: 'CRH_DIABETE', oldLabel: "Compte-Rendu d'Hospitalisation", newLabel: 'Compte-Rendu d’Hospitalisation — Diabéto' },
  { code: 'CRC_DIABETE', oldLabel: 'Compte Rendu de Consultation', newLabel: 'Compte Rendu de Consultation — Diabéto' },
]

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const item of LABELS) {
    await sql`
      UPDATE clinical_document_types SET label = ${item.newLabel} WHERE code = ${item.code}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const item of LABELS) {
    await sql`
      UPDATE clinical_document_types SET label = ${item.oldLabel} WHERE code = ${item.code}
    `.execute(db)
  }
}

