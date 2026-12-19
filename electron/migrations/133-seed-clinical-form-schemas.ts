import { type Kysely, sql } from 'kysely'
import {
  CLINICAL_DOCUMENT_TYPE_VARIANTS,
  CRH_DIABETE_FORM_SCHEMA,
  CRC_DIABETE_FORM_SCHEMA,
  SERVICE_LOOKUP_PATTERNS,
  VARIANT_CODES,
  buildVariantSchema,
} from './lib/clinical-form-schemas'

const BASE_SCHEMAS: Record<string, unknown> = {
  CRH_DIABETE: CRH_DIABETE_FORM_SCHEMA,
  CRC_DIABETE: CRC_DIABETE_FORM_SCHEMA,
}

function isEmptySchema(raw: unknown): boolean {
  if (raw == null) return true
  const value = typeof raw === 'string' ? raw.trim() : raw
  return value === '' || value === '[]' || value === 'null' || value === '{}'
}

function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

async function findServiceId(db: Kysely<unknown>, patterns: string[], hasCodeColumn: boolean): Promise<number | null> {
  const columns = hasCodeColumn ? 'id, name, code' : 'id, name'
  const result = await sql<{ id: number; name: string; code?: string }>`
    SELECT ${sql.raw(columns)} FROM services
  `.execute(db)
  const rows = result.rows

  for (const pattern of patterns) {
    const needle = normalize(pattern)
    if (!needle) continue
    const match = rows.find(
      (row) => normalize(row.name).includes(needle) || (row.code != null && normalize(row.code).includes(needle)),
    )
    if (match?.id != null) return match.id
  }
  return null
}

export async function up(db: Kysely<unknown>): Promise<void> {
  // ─── 1. Schémas de base : uniquement si le stockage est vide/legacy ──────
  for (const [code, schema] of Object.entries(BASE_SCHEMAS)) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    const row = rows[0]
    if (!row) continue
    if (!isEmptySchema(row.form_schema)) continue // ne jamais écraser un schéma personnalisé

    await sql`
      UPDATE clinical_document_types SET form_schema = ${JSON.stringify(schema)} WHERE id = ${row.id}
    `.execute(db)
  }

  // ─── 2. Variantes CRH/CRC (idempotent) ──────────────────────────────────
  for (const variant of CLINICAL_DOCUMENT_TYPE_VARIANTS) {
    await sql`
      INSERT OR IGNORE INTO clinical_document_types
        (id, code, label, description, form_schema, category, is_active, contact_types, service_ids, created_at)
      VALUES
        (${variant.id}, ${variant.code}, ${variant.label}, ${variant.description},
         ${JSON.stringify(buildVariantSchema(variant))}, ${variant.category}, 1,
         ${JSON.stringify(variant.contactTypes)}, '[]', datetime('now'))
    `.execute(db)
  }

  // ─── 3. Mapping service_ids (recherche code/nom, tolérant si absent) ────
  const codeResult = await sql<{ name: string }>`
    SELECT name FROM pragma_table_info('services') WHERE name = 'code'
  `.execute(db)
  const hasCodeColumn = codeResult.rows.length > 0

  for (const variant of CLINICAL_DOCUMENT_TYPE_VARIANTS) {
    const { rows } = await sql<{ id: string; service_ids: string | null }>`
      SELECT id, service_ids FROM clinical_document_types WHERE code = ${variant.code}
    `.execute(db)
    const row = rows[0]
    if (!row || !isEmptySchema(row.service_ids)) continue // préserve un mapping personnalisé

    const serviceId = await findServiceId(db, SERVICE_LOOKUP_PATTERNS[variant.serviceKey] ?? [], hasCodeColumn)
    const serviceIds = serviceId != null ? [serviceId] : []
    await sql`
      UPDATE clinical_document_types SET service_ids = ${JSON.stringify(serviceIds)} WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Les variantes sont supprimées ...
  for (const code of VARIANT_CODES) {
    await sql`DELETE FROM clinical_document_types WHERE code = ${code}`.execute(db)
  }

  // ... et seuls les schémas de base que NOUS avons seedés sont restaurés.
  for (const [code, schema] of Object.entries(BASE_SCHEMAS)) {
    const seeded = JSON.stringify(schema)
    await sql`
      UPDATE clinical_document_types SET form_schema = '[]'
      WHERE code = ${code} AND form_schema = ${seeded}
    `.execute(db)
  }
}
