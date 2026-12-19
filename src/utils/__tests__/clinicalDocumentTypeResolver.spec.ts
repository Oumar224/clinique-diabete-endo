import { describe, it, expect } from 'vitest'
import {
  resolveClinicalDocumentTypeForEncounter,
  resolveEncounterServiceId,
  supportsClinicalContactType,
  type ResolvableClinicalDocumentType,
} from '../clinicalDocumentTypeResolver'

const SVC_CARDIO = 1
const SVC_ENDO = 2
const SVC_MED_GEN = 3
const SVC_UNKNOWN = 999

function makeType(
  overrides: Partial<ResolvableClinicalDocumentType> & { id: string; code: string; label: string },
): ResolvableClinicalDocumentType {
  return {
    isActive: true,
    contactTypes: [],
    serviceIds: [],
    ...overrides,
  }
}

const CRC_CARDIO = makeType({
  id: 'dt-crc-cardio',
  code: 'CRC_CARDIO',
  label: 'Compte rendu de consultation cardiologique',
  contactTypes: ['consultation'],
  serviceIds: [SVC_CARDIO],
})

const CRH_CARDIO = makeType({
  id: 'dt-crh-cardio',
  code: 'CRH_CARDIO',
  label: "Compte rendu d'hospitalisation cardiologique",
  contactTypes: ['hospitalisation'],
  serviceIds: [SVC_CARDIO],
})

const CRC_ENDO = makeType({
  id: 'dt-crc-endo',
  code: 'CRC_ENDO',
  label: 'Compte rendu de consultation endocrinologique',
  contactTypes: ['consultation'],
  serviceIds: [SVC_ENDO],
})

const CRH_ENDO = makeType({
  id: 'dt-crh-endo',
  code: 'CRH_ENDO',
  label: "Compte rendu d'hospitalisation endocrinologique",
  contactTypes: ['hospitalisation'],
  serviceIds: [SVC_ENDO],
})

const CRC_MEDGEN = makeType({
  id: 'dt-crc-medgen',
  code: 'CRC_MEDGEN',
  label: 'Compte rendu de consultation de médecine générale',
  contactTypes: ['consultation'],
  serviceIds: [SVC_MED_GEN],
})

const CATALOG = [CRC_CARDIO, CRH_CARDIO, CRC_ENDO, CRH_ENDO, CRC_MEDGEN]

describe('clinicalDocumentTypeResolver', () => {
  describe('resolveEncounterServiceId', () => {
    it('prefers encounter.service_id and falls back to care unit service', () => {
      expect(resolveEncounterServiceId({ service_id: SVC_CARDIO })).toBe(SVC_CARDIO)
      expect(resolveEncounterServiceId({ service_id: null, care_unit: { service_id: SVC_ENDO } })).toBe(SVC_ENDO)
      expect(resolveEncounterServiceId({ service_id: null, care_unit_service_id: SVC_MED_GEN })).toBe(SVC_MED_GEN)
      expect(resolveEncounterServiceId({ service_id: 1, careUnit: { service_id: SVC_ENDO } })).toBe(1)
      expect(resolveEncounterServiceId({})).toBeNull()
      expect(resolveEncounterServiceId(null)).toBeNull()
    })
  })

  describe('supportsClinicalContactType', () => {
    it('accepts compatible contact types and treats an empty list as legacy wildcard', () => {
      expect(supportsClinicalContactType(CRC_CARDIO, 'consultation')).toBe(true)
      expect(supportsClinicalContactType(CRC_CARDIO, 'hospitalisation')).toBe(false)
      expect(supportsClinicalContactType(makeType({ id: 'a', code: 'A', label: 'A', contactTypes: [] }), 'hospitalisation')).toBe(true)
      expect(supportsClinicalContactType(makeType({ id: 'a', code: 'A', label: 'A', contactTypes: undefined }), 'consultation')).toBe(true)
    })

    it('rejects inactive types and missing contact type', () => {
      expect(supportsClinicalContactType({ ...CRC_CARDIO, isActive: false }, 'consultation')).toBe(false)
      expect(supportsClinicalContactType(CRC_CARDIO, '')).toBe(false)
      expect(supportsClinicalContactType(CRC_CARDIO, null)).toBe(false)
    })
  })

  describe('resolveClinicalDocumentTypeForEncounter', () => {
    it('resolves cardio consultation to CRC_CARDIO', () => {
      const encounter = { contact_type: 'consultation', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBe(CRC_CARDIO)
    })

    it('resolves endocrinology hospitalisation to CRH_ENDO', () => {
      const encounter = { contact_type: 'hospitalisation', service_id: SVC_ENDO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBe(CRH_ENDO)
    })

    it('resolves med-gen consultation to CRC_MEDGEN', () => {
      const encounter = { contact_type: 'consultation', service_id: SVC_MED_GEN }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBe(CRC_MEDGEN)
    })

    it('returns null for an unknown service (never picks arbitrarily)', () => {
      const encounter = { contact_type: 'consultation', service_id: SVC_UNKNOWN }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBeNull()

      // Even with a single compatible type, a known service must match its serviceIds.
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [CRC_CARDIO])).toBeNull()
    })

    it('excludes document types incompatible with the encounter contact_type', () => {
      const encounter = { contact_type: 'hospitalisation', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [CRC_CARDIO])).toBeNull()
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBe(CRH_CARDIO)
    })

    it('excludes inactive document types', () => {
      const inactive = { ...CRC_CARDIO, isActive: false }
      const encounter = { contact_type: 'consultation', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [inactive])).toBeNull()
    })

    it('returns null when several active types match the same contact type and service', () => {
      const duplicate = makeType({
        id: 'dt-crc-cardio-2',
        code: 'CRC_CARDIO_2',
        label: 'Doublon cardio',
        contactTypes: ['consultation'],
        serviceIds: [SVC_CARDIO],
      })
      const encounter = { contact_type: 'consultation', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [CRC_CARDIO, duplicate])).toBeNull()
    })

    it('prefers a service-matched type over a general compatible type', () => {
      const general = makeType({
        id: 'dt-crc-general',
        code: 'CRC_GENERAL',
        label: 'Compte rendu général',
        contactTypes: ['consultation'],
        serviceIds: [],
      })
      const encounter = { contact_type: 'consultation', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [general, CRC_CARDIO])).toBe(CRC_CARDIO)
    })

    it('uses the care unit service when encounter.service_id is absent', () => {
      const hospitalisation = {
        contact_type: 'hospitalisation',
        service_id: null,
        care_unit: { service_id: SVC_ENDO },
      }
      expect(resolveClinicalDocumentTypeForEncounter(hospitalisation, CATALOG)).toBe(CRH_ENDO)

      const consultation = {
        contact_type: 'consultation',
        service_id: null,
        care_unit_service_id: SVC_MED_GEN,
      }
      expect(resolveClinicalDocumentTypeForEncounter(consultation, CATALOG)).toBe(CRC_MEDGEN)
    })

    it('returns null when no encounter or contact_type is provided', () => {
      expect(resolveClinicalDocumentTypeForEncounter(null, CATALOG)).toBeNull()
      expect(resolveClinicalDocumentTypeForEncounter(undefined, CATALOG)).toBeNull()
      expect(resolveClinicalDocumentTypeForEncounter({ service_id: SVC_CARDIO }, CATALOG)).toBeNull()
    })

    it('resolves a single compatible candidate when encounter has no service_id', () => {
      const encounter = { contact_type: 'consultation', service_id: null }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [CRC_CARDIO])).toBe(CRC_CARDIO)
      // Multiple compatible types remain ambiguous -> manual choice.
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBeNull()
    })

    it('returns null when catalog has no active compatible type', () => {
      const encounter = { contact_type: 'soin_externe', service_id: SVC_CARDIO }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, CATALOG)).toBeNull()
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [])).toBeNull()
    })

    it('supports legacy contactTypes undefined and ignores serviceIds undefined when matching', () => {
      const legacy = makeType({
        id: 'dt-legacy',
        code: 'LEGACY',
        label: 'Legacy',
        contactTypes: undefined,
        serviceIds: undefined,
      })
      const encounter = { contact_type: 'consultation', service_id: SVC_MED_GEN }
      expect(resolveClinicalDocumentTypeForEncounter(encounter, [legacy])).toBeNull()
      expect(resolveClinicalDocumentTypeForEncounter({ contact_type: 'consultation', service_id: null }, [legacy])).toBe(legacy)
    })
  })
})
