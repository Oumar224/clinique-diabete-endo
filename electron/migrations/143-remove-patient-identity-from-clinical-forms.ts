import { type Kysely, sql } from 'kysely'

/**
 * Migration 143 — Retrait des champs d'identité patient des formulaires cliniques.
 *
 * Les informations patient (nom, prénom(s), âge, sexe, téléphone, adresse,
 * profession, personne à contacter, quartier, commune, civilité…) sont déjà
 * connues via la fiche patient : elles ne doivent plus être saisies dans les
 * formulaires du Dossier clinique.
 *
 * La migration nettoie les schémas DÉJÀ stockés (legacy plats et v2) sans
 * toucher aux valeurs des documents existants :
 *  - supprime les champs d'identité (top-level et customFields v2) ;
 *  - supprime les marqueurs/sections/onglets devenus vides ;
 *  - renomme les sections/onglets « Identité » encore pourvus de champs
 *    non-identité (date, motif, type de document…) en « Informations générales ».
 *
 * Les schémas sources (blank-form-schemas) sont également nettoyés pour les
 * installations neuves. Les personnalisations (titre de section modifié,
 * autres onglets, extends, hiddenTabs, champs libres) sont préservées.
 */

const IDENTITY_KEYS = new Set<string>([
  'nom', 'prenom', 'prenoms', 'prenomsNom', 'nomPrenoms', 'nomPatient', 'patient',
  'civilite', 'sexe', 'age', 'ageSecond', 'dateNaissance', 'naissance',
  'tel', 'telephone', 'adresse', 'residence', 'profession',
  'personneAContacter', 'quartier', 'commune',
])

const IDENTITY_TITLES = new Set<string>(['identite', 'identité'])
const GENERIC_INFO_TITLE = 'Informations générales'

function fieldKey(field: any): string {
  return String(field?.key ?? field?.name ?? '')
}

function isIdentityField(field: any): boolean {
  return IDENTITY_KEYS.has(fieldKey(field))
}

function isIdentityTitle(value: unknown): boolean {
  return IDENTITY_TITLES.has(String(value ?? '').trim().toLowerCase())
}

function isSectionMarker(field: any): boolean {
  return field?.type === 'static' && fieldKey(field).startsWith('section_')
}

function isIdentityMarker(field: any): boolean {
  return fieldKey(field) === 'section_identite' || isIdentityTitle(field?.text) || isIdentityTitle(field?.label)
}

/** Schémas legacy : tableau plat de champs avec marqueurs static `section_*`. */
function stripFlatSchema(fields: any[]): any[] {
  const withoutIdentity = fields.filter((field) => !isIdentityField(field))
  const result: any[] = []
  let index = 0
  while (index < withoutIdentity.length) {
    const field = withoutIdentity[index]
    if (!isSectionMarker(field)) {
      result.push(field)
      index++
      continue
    }
    const body: any[] = []
    let next = index + 1
    while (next < withoutIdentity.length && !isSectionMarker(withoutIdentity[next])) {
      body.push(withoutIdentity[next])
      next++
    }
    const identityMarker = isIdentityMarker(field)
    const hasEntryField = body.some((item) => item && item.type !== 'static')
    if (!identityMarker) {
      result.push(field, ...body)
    } else if (hasEntryField) {
      result.push({ ...field, label: GENERIC_INFO_TITLE, text: GENERIC_INFO_TITLE }, ...body)
    }
    // Marqueur identité sans champ de saisie restant : section retirée.
    index = next
  }
  return result
}

/** Schémas v2 : tabs > sections > fields + customFields. */
function stripV2Schema(schema: Record<string, any>): Record<string, any> {
  const next: Record<string, any> = { ...schema }

  if (Array.isArray(schema.customFields)) {
    next.customFields = schema.customFields.filter((field: any) => !isIdentityField(field))
  }

  if (Array.isArray(schema.tabs)) {
    const tabs: any[] = []
    for (const tab of schema.tabs) {
      if (!Array.isArray(tab?.sections)) {
        tabs.push(tab)
        continue
      }
      const sections: any[] = []
      for (const section of tab.sections) {
        const originalFields = section?.fields
        if (!Array.isArray(originalFields)) {
          sections.push(isIdentityTitle(section?.title) ? { ...section, title: GENERIC_INFO_TITLE } : section)
          continue
        }
        const filteredFields = originalFields.filter((field: any) => !isIdentityField(field))
        if (originalFields.length > 0 && filteredFields.length === 0) {
          continue // section vidée par le retrait des seuls champs identité
        }
        let nextSection: any = { ...section, fields: filteredFields }
        if (isIdentityTitle(section?.title)) {
          nextSection = { ...nextSection, title: GENERIC_INFO_TITLE }
        }
        sections.push(nextSection)
      }
      if (tab.sections.length > 0 && sections.length === 0) {
        continue // onglet vidé
      }
      let nextTab: any = { ...tab, sections }
      if (isIdentityTitle(tab?.title) || (!tab?.title && tab?.key === 'identite')) {
        nextTab = { ...nextTab, title: GENERIC_INFO_TITLE }
      }
      tabs.push(nextTab)
    }
    next.tabs = tabs
  }

  return next
}

export async function up(db: Kysely<unknown>): Promise<void> {
  const { rows } = await sql<{ id: string; form_schema: string | null }>`
    SELECT id, form_schema FROM clinical_document_types
  `.execute(db)

  for (const row of rows) {
    if (!row.form_schema) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(row.form_schema)
    } catch {
      continue
    }
    let next: unknown
    if (Array.isArray(parsed)) {
      next = stripFlatSchema(parsed)
    } else if (parsed && typeof parsed === 'object' && (parsed as Record<string, any>).version === 2) {
      next = stripV2Schema(parsed as Record<string, any>)
    } else {
      continue
    }
    const before = JSON.stringify(parsed)
    const after = JSON.stringify(next)
    if (after === before) continue
    await sql`
      UPDATE clinical_document_types SET form_schema = ${after} WHERE id = ${row.id}
    `.execute(db)
  }
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // Les champs retirés des schémas ne sont pas restaurés (aucune perte de
  // données : les valeurs des documents existants restent dans form_data).
}

