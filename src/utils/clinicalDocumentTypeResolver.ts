/**
 * Pure resolution of the clinical document type matching an encounter.
 *
 * The catalog is database-driven:
 * - `contactTypes` lists the contact types supported by a document type
 *   (empty/undefined keeps the legacy "all contact types" behavior).
 * - `serviceIds` lists the services a document type is dedicated to.
 *
 * Resolution is intentionally conservative: when the encounter/service pair
 * does not identify exactly one active and compatible type, we return `null`
 * and leave the manual choice to the user.
 */

export interface ResolvableClinicalDocumentType {
  id?: string
  code?: string
  label?: string
  isActive?: boolean
  contactTypes?: string[]
  serviceIds?: number[]
}

export interface ResolvableEncounter {
  contact_type?: string | null
  service_id?: number | string | null
  care_unit_id?: number | null
  /** Optional denormalized care-unit service, when the encounter DTO provides it. */
  care_unit_service_id?: number | string | null
  care_unit?: { service_id?: number | string | null } | null
  careUnit?: { service_id?: number | string | null } | null
}

function normalizeServiceId(value: unknown): number | null {
  if (value == null || value === '') return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

/** Returns the encounter's service, falling back to the care unit's service. */
export function resolveEncounterServiceId(
  encounter: ResolvableEncounter | null | undefined,
): number | null {
  if (!encounter) return null
  const direct = normalizeServiceId(encounter.service_id)
  if (direct != null) return direct
  const careUnitService =
    normalizeServiceId(encounter.care_unit_service_id)
    ?? normalizeServiceId(encounter.care_unit?.service_id)
    ?? normalizeServiceId(encounter.careUnit?.service_id)
  return careUnitService
}

export function isClinicalDocumentTypeActive(
  documentType: Pick<ResolvableClinicalDocumentType, 'isActive'>,
): boolean {
  return documentType.isActive !== false
}

/**
 * A missing/empty `contactTypes` list is treated as compatible with all
 * contact types (legacy database rows). Inactive types are never compatible.
 */
export function supportsClinicalContactType(
  documentType: Pick<ResolvableClinicalDocumentType, 'isActive' | 'contactTypes'>,
  contactType: string | null | undefined,
): boolean {
  if (!isClinicalDocumentTypeActive(documentType)) return false
  if (!contactType) return false
  const supported = documentType.contactTypes
  if (!supported || supported.length === 0) return true
  return supported.includes(contactType)
}

function matchesService(
  documentType: ResolvableClinicalDocumentType,
  serviceId: number,
): boolean {
  if (!Array.isArray(documentType.serviceIds) || documentType.serviceIds.length === 0) {
    return false
  }
  return documentType.serviceIds.some((id) => normalizeServiceId(id) === serviceId)
}

export function resolveClinicalDocumentTypeForEncounter<
  T extends ResolvableClinicalDocumentType,
>(
  encounter: ResolvableEncounter | null | undefined,
  documentTypes: readonly T[],
): T | null {
  const contactType = encounter?.contact_type
  if (!contactType) return null

  const compatible = documentTypes.filter((documentType) =>
    supportsClinicalContactType(documentType, contactType),
  )
  if (compatible.length === 0) return null

  const serviceId = resolveEncounterServiceId(encounter)
  if (serviceId == null) {
    return compatible.length === 1 ? compatible[0] : null
  }

  const candidates = compatible.filter((documentType) =>
    matchesService(documentType, serviceId),
  )
  return candidates.length === 1 ? candidates[0] : null
}
