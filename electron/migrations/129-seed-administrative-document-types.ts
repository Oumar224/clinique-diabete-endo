import { type Kysely, sql } from 'kysely'

interface AdministrativeDocumentTypeSeed {
  id: string
  code: string
  label: string
  sortOrder: number
}

// Fixed UUIDs (reserved `aaaaaaaa-…` range) for determinism across re-runs.
const ADMINISTRATIVE_DOCUMENT_TYPE_SEEDS: AdministrativeDocumentTypeSeed[] = [
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', code: 'DEMANDE_DEVIS', label: 'Demande de devis', sortOrder: 1 },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', code: 'NOTE_DE_SERVICE', label: 'Note de service', sortOrder: 2 },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003', code: 'ATTESTATION', label: 'Attestation', sortOrder: 3 },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000004', code: 'COURRIER', label: 'Courrier', sortOrder: 4 },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000005', code: 'COMPTE_RENDU', label: 'Compte rendu', sortOrder: 5 },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000006', code: 'BON_DE_COMMANDE', label: 'Bon de commande', sortOrder: 6 },
]

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const seed of ADMINISTRATIVE_DOCUMENT_TYPE_SEEDS) {
    await sql`
      INSERT OR IGNORE INTO administrative_document_types
        (id, code, label, active, sort_order)
      VALUES (${seed.id}, ${seed.code}, ${seed.label}, 1, ${seed.sortOrder})
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const seed of ADMINISTRATIVE_DOCUMENT_TYPE_SEEDS) {
    await sql`DELETE FROM administrative_document_types WHERE code = ${seed.code}`.execute(db)
  }
}
