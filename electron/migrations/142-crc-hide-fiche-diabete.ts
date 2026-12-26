import { type Kysely, sql } from 'kysely'

/**
 * Le CRC adopte la même structure que la CRH sauf la fiche diabète :
 * complètement absente du CRC (onglet masqué, jamais affiché ni exporté).
 *
 * Cette migration met à jour les schémas DÉJÀ stockés (la migration 133 ne
 * seed que les bases vides et n'écrase jamais une personnalisation) :
 *  - CRC_DIABETE (schéma de base) : ajoute `ficheDiabete` aux `hiddenTabs`
 *    existants, sans toucher aux autres masquages.
 *  - CRC_CARDIO / CRC_ENDO / CRC_MED_GEN (variantes) : remplace en plus
 *    `evolution` par `ficheDiabete` dans `hiddenTabs` (l'onglet évolution
 *    redevient visible, comme sur la CRH).
 *
 * Tout le reste du schéma (onglets personnalisés, customFields, extends) est
 * préservé. Aucune donnée de fiche diabète n'est supprimée des documents
 * existants : elles restent en base mais ne sont plus affichées ni exportées.
 *
 * Le numéro 141 étant déjà pris par la migration document-delivery
 * (`141-add-document-delivery-cc`), cette migration porte le numéro 142.
 */

/** Codes dont le form_schema doit être corrigé. */
const CRC_SCHEMA_CODES = ['CRC_DIABETE', 'CRC_CARDIO', 'CRC_ENDO', 'CRC_MED_GEN']

/** Code du schéma de base CRC ; les autres codes sont des variantes qui l'étendent. */
const CRC_BASE_CODE = 'CRC_DIABETE'

interface SchemaUpdate {
  changed: boolean
  hiddenTabs: string[]
}

/**
 * Parse le champ form_schema et vérifie que c'est un schéma v2 objet.
 * Retourne null sinon (stockage legacy '[]', JSON invalide, version ≠ 2).
 */
function readSchema(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const schema = parsed as Record<string, unknown>
  if (schema.version !== 2) return null
  return schema
}

function currentHiddenTabs(schema: Record<string, unknown>): string[] {
  return Array.isArray(schema.hiddenTabs)
    ? schema.hiddenTabs.filter((key): key is string => typeof key === 'string')
    : []
}

/**
 * Recalcule `hiddenTabs` pour un schéma CRC : ajoute `ficheDiabete` en
 * conservant les masquages existants ; pour une variante, retire en plus
 * `evolution` (l'onglet redevient visible).
 */
function recomputeHiddenTabs(schema: Record<string, unknown>, variant: boolean): SchemaUpdate {
  const current = currentHiddenTabs(schema)
  const next = variant ? current.filter((key) => key !== 'evolution') : [...current]
  if (!next.includes('ficheDiabete')) next.push('ficheDiabete')

  const changed =
    next.length !== current.length ||
    next.some((key, idx) => key !== current[idx])

  return { changed, hiddenTabs: next }
}

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const code of CRC_SCHEMA_CODES) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    const row = rows[0]
    if (!row) continue

    const schema = readSchema(row.form_schema)
    if (!schema) continue // stockage illisible ou legacy : ne rien écraser

    const update = recomputeHiddenTabs(schema, code !== CRC_BASE_CODE)
    if (!update.changed) continue

    const next = { ...schema, hiddenTabs: update.hiddenTabs }
    await sql`
      UPDATE clinical_document_types
      SET form_schema = ${JSON.stringify(next)}
      WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Restaure l'état antérieur à 142, à l'inverse exact de up() : la base ne
  // perd que `ficheDiabete` (ses autres masquages sont conservés), les
  // variantes récupèrent `evolution` masqué. Les autres personnalisations
  // sont conservées.
  for (const code of CRC_SCHEMA_CODES) {
    const { rows } = await sql<{ id: string; form_schema: string | null }>`
      SELECT id, form_schema FROM clinical_document_types WHERE code = ${code}
    `.execute(db)
    const row = rows[0]
    if (!row) continue

    const schema = readSchema(row.form_schema)
    if (!schema) continue

    const current = currentHiddenTabs(schema)
    const next: Record<string, unknown> = { ...schema }
    if (code === CRC_BASE_CODE) {
      // La base n'a jamais eu `evolution` masqué par cette migration : on
      // retire uniquement `ficheDiabete`.
      const kept = current.filter((key) => key !== 'ficheDiabete')
      if (kept.length === 0) delete next.hiddenTabs
      else next.hiddenTabs = kept
    } else {
      // Les variantes masquaient l'évolution avant 142.
      next.hiddenTabs = [...current.filter((key) => key !== 'ficheDiabete'), 'evolution']
    }
    await sql`
      UPDATE clinical_document_types
      SET form_schema = ${JSON.stringify(next)}
      WHERE id = ${row.id}
    `.execute(db)
  }
}
