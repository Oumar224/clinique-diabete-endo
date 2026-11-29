// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Invoice } from '@/composables/useInvoices'
import type { LaboFactureComptable } from '@/composables/useLaboFactures'
import {
  buildFactureRows,
  filterFactureRows,
  statutLaboVersStatus,
  toCabinetRow,
  toLaboRow,
} from '../factures-list'

function cabinetInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 7,
    numero: 'FAC-2026-0007',
    date: '2026-11-18',
    patient_id: 3,
    patient_nom: 'Camara',
    patient_prenom: 'Fatoumata',
    montant_total: 60_000,
    montant_restant: 20_000,
    status: 'partiel',
    ...overrides,
  } as Invoice
}

function laboFacture(overrides: Partial<LaboFactureComptable> = {}): LaboFactureComptable {
  return {
    id: 21,
    numero: 'LAB-0021',
    date: '2026-11-20',
    patient: 'Aïssatou Diallo',
    patientExterne: false,
    montant: 30_000,
    montantPaye: 0,
    reste: 30_000,
    statutPaiement: 'non_paye',
    examenLabel: 'Glycémie',
    statut: 'termine',
    ...overrides,
  }
}

describe('statutLaboVersStatus', () => {
  it('traduit chaque statut laboratoire vers le vocabulaire facturation', () => {
    expect(statutLaboVersStatus('non_paye')).toBe('en_attente')
    expect(statutLaboVersStatus('partiel')).toBe('partiel')
    expect(statutLaboVersStatus('paye')).toBe('payé')
    expect(statutLaboVersStatus('exonere')).toBe('exonéré')
  })
})

describe('toCabinetRow / toLaboRow', () => {
  it('conserve la facture du cabinet et marque l’origine', () => {
    const invoice = cabinetInvoice()
    const row = toCabinetRow(invoice)

    expect(row.origine).toBe('Cabinet')
    expect(row.patient_externe).toBe(false)
    expect(row.numero).toBe('FAC-2026-0007')
    expect(row.montant_restant).toBe(20_000)
    expect(row.invoice).toBe(invoice)
    expect(row.labo).toBeUndefined()
  })

  it('normalise une facture laboratoire sans créer de facture cabinet', () => {
    const row = toLaboRow(laboFacture())

    expect(row.origine).toBe('Laboratoire')
    expect(row.patient_nom).toBe('Aïssatou Diallo')
    expect(row.status).toBe('en_attente')
    expect(row.montant_total).toBe(30_000)
    expect(row.montant_restant).toBe(30_000)
    expect(row.invoice).toBeUndefined()
    expect(row.labo?.id).toBe(21)
  })

  it('expose un patient externe et un numéro de secours', () => {
    const row = toLaboRow(
      laboFacture({ numero: null, patient: 'Patient externe', patientExterne: true }),
    )

    expect(row.patient_externe).toBe(true)
    expect(row.numero).toBe('—')
  })
})

describe('buildFactureRows', () => {
  it('concatène les deux origines dans l’ordre cabinet puis laboratoire', () => {
    const rows = buildFactureRows(
      [cabinetInvoice()],
      [laboFacture({ id: 1 }), laboFacture({ id: 2 })],
    )

    expect(rows.map((row) => row.origine)).toEqual(['Cabinet', 'Laboratoire', 'Laboratoire'])
    expect(rows).toHaveLength(3)
  })

  it('retourne une liste vide quand les deux sources sont vides', () => {
    expect(buildFactureRows([], [])).toEqual([])
  })
})

describe('filterFactureRows', () => {
  const rows = buildFactureRows(
    [cabinetInvoice(), cabinetInvoice({ id: 8, numero: 'FAC-0008', status: 'payé', patient_nom: 'Barry' })],
    [laboFacture()],
  )

  it('filtre sur le statut commun aux deux origines', () => {
    expect(filterFactureRows(rows, { status: 'partiel' })).toHaveLength(1)
    expect(filterFactureRows(rows, { status: 'en_attente' })).toHaveLength(1)
    expect(filterFactureRows(rows, { status: 'en_attente' })[0].origine).toBe('Laboratoire')
  })

  it('recherche le numéro et le nom sans tenir compte de la casse ni des espaces', () => {
    expect(filterFactureRows(rows, { search: '  lab-0021 ' })).toHaveLength(1)
    expect(filterFactureRows(rows, { search: 'barry' })).toHaveLength(1)
    expect(filterFactureRows(rows, { search: 'diallo' })[0].labo?.id).toBe(21)
  })

  it('combine statut et recherche', () => {
    expect(filterFactureRows(rows, { status: 'en_attente', search: 'diallo' })).toHaveLength(1)
    expect(filterFactureRows(rows, { status: 'payé', search: 'diallo' })).toHaveLength(0)
  })

  it('retourne toutes les lignes sans filtre', () => {
    expect(filterFactureRows(rows)).toHaveLength(3)
    expect(filterFactureRows(rows, { search: '   ' })).toHaveLength(3)
  })
})
