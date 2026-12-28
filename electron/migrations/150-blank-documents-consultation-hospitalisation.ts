import { type Kysely, sql } from 'kysely'

/**
 * Migration 150 — Documents vierges disponibles en consultation et hospitalisation.
 *
 * Les 8 documents cliniques vierges étaient limités au contact « consultation ».
 * Ils doivent désormais être proposés dans les dossiers de consultation comme
 * d'hospitalisation : contact_types = ["consultation", "hospitalisation"].
 * Migration idempotente et réversible (retour à la consultation seule).
 */

export const BLANK_DOCUMENT_CODES = [
  'fiche-pratique-hdj',
  'fiche-reference-patient',
  'lettre-bilan-oph-cardio',
  'lettre-demande-avis',
  'ordo-groupes',
  'ordo-sortie',
  'protocole-insuline-lente',
  'protocole-insuline-semi-lente',
] as const

const CONTACT_TYPES_BOTH = JSON.stringify(['consultation', 'hospitalisation'])
const CONTACT_TYPES_CONSULTATION = JSON.stringify(['consultation'])

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const code of BLANK_DOCUMENT_CODES) {
    await sql`
      UPDATE clinical_document_types
      SET contact_types = ${CONTACT_TYPES_BOTH}
      WHERE code = ${code}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const code of BLANK_DOCUMENT_CODES) {
    await sql`
      UPDATE clinical_document_types
      SET contact_types = ${CONTACT_TYPES_CONSULTATION}
      WHERE code = ${code}
    `.execute(db)
  }
}
