import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Kysely, sql } from 'kysely'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { MigrationService } from '../migration.service'
import { LaboratoireService } from '../laboratoire.service'
import { LaboratoireStockService } from '../laboratoire-stock.service'
import { ExamRequestService } from '../exam-request.service'
import { ExamRequestEntity } from '../../entities/exam-request.entity'
import { CaisseService } from '../caisse.service'
import type { DB } from '../../entities/database'

/**
 * Parcours laboratoire de bout en bout sur une base SQLite réelle :
 * migrations → demande interne/externe → prélèvement → résultat,
 * puis catalogue → entrée/sortie de stock → commande → réception.
 */
describe('Laboratoire (demandes + stock)', () => {
  let db: Kysely<DB>
  let dbDir: string
  let labo: LaboratoireService
  let stock: LaboratoireStockService

  const fakeDatasource = { getInstance: () => db }

  beforeEach(async () => {
    dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-labo-'))
    const dialect = new NodeSqliteDialect(path.join(dbDir, 'test.db'))
    db = new Kysely<DB>({ dialect })
    await new MigrationService(db).runMigrations()
    labo = new LaboratoireService(fakeDatasource as never)
    stock = new LaboratoireStockService(fakeDatasource as never)
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dbDir, { recursive: true, force: true })
  })

  it('crée une demande interne, la prélève et la réalise', async () => {
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Diallo',
        prenom: 'Amadou',
        date_naissance: '1980-01-01',
        nir: 'NIR-LABO-1',
        telephone: '+224600000001',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const examens = await labo.listExamens()
    expect(examens.length).toBeGreaterThan(0)
    const examenId = examens[0].id

    const created = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examenId],
      examenId,
      priorite: 'normale',
      plannedHour: 9,
    })

    expect(created.numero).toMatch(/^LB-\d{8}-\d{4}$/)
    expect(created.statut).toBe('en_attente')
    expect(created.patient_id).toBe(patient.id)
    // Le patient du dossier et l'heure planifiée remontent dans la worklist.
    expect(created.patient_nom).toBe('Diallo')
    expect(created.patient_prenom).toBe('Amadou')
    const worklist = await labo.listWorklist({})
    const ligne = worklist.find((r) => r.id === created.id)
    expect(ligne?.patient_nom).toBe('Diallo')
    expect(ligne?.patient_prenom).toBe('Amadou')
    expect(ligne?.planned_hour).toBe(9)
    const dto = ExamRequestEntity.toDto(ligne!)
    expect(dto.patientNom).toBe('Diallo')
    expect(dto.patientPrenom).toBe('Amadou')

    const preleve = await labo.enregistrerPrelevement(created.id!, {
      prelevementType: 'Sang',
    })
    expect(preleve.statut).toBe('en_cours')
    expect(preleve.prelevement_type).toBe('Sang')

    const realise = await labo.updateStatut(created.id!, 'realise')
    expect(realise.statut).toBe('realise')
    expect(realise.realized_at).toBeTruthy()
  })

  it('crée une demande externe sans dossier patient', async () => {
    const examens = await labo.listExamens()
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      externeSexe: 'F',
      externeTelephone: '+224600000002',
      prescripteurExterneNom: 'Dr Bah',
      prescripteurExterneStructure: 'Cabinet Espoir',
      examIds: [examens[0].id],
      priorite: 'urgente',
      montant: 150000,
    })

    expect(created.patient_id).toBeFalsy()
    expect(created.patient_externe).toBe(1)
    expect(created.externe_nom).toBe('Camara')
    expect(created.priorite).toBe('urgente')
    expect(created.statut_paiement).toBe('non_paye')

    const worklist = await labo.listWorklist({ patientExterne: true })
    expect(worklist.some((r) => r.id === created.id)).toBe(true)

    const stats = await labo.stats()
    expect(stats.externes).toBeGreaterThanOrEqual(1)

    // Encaissement partiel puis solde.
    const partiel = await labo.enregistrerPaiement(created.id!, {
      montant: 50_000,
      modePaiement: 'espece',
      reference: 'REC-001',
    })
    expect(partiel.statut_paiement).toBe('partiel')
    expect(partiel.montant_paye).toBe(50_000)

    const solde = await labo.enregistrerPaiement(created.id!, {
      montant: 100_000,
      modePaiement: 'mobile_money',
    })
    expect(solde.statut_paiement).toBe('paye')
    expect(solde.montant_paye).toBe(150_000)

    const paiements = await labo.listPaiements(created.id!)
    expect(paiements).toHaveLength(2)

    // Les encaissements laboratoire remontent dans la caisse unifiée.
    const caisse = new CaisseService(fakeDatasource as never)
    const synthese = await caisse.getSynthese()
    const sourceLabo = synthese.parSource.find((s) => s.source === 'laboratoire')
    expect(sourceLabo?.entrees).toBe(150_000)
  })

  it('liste les factures comptables des deux origines avec le bon reste', async () => {
    const examens = await labo.listExamens()
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Diallo',
        prenom: 'Amadou',
        date_naissance: '1980-01-01',
        nir: 'NIR-FACTURES-1',
        telephone: '+224600000010',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const interne = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examens[0].id],
      montant: 25_000,
      priorite: 'normale',
    })
    const externe = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      examIds: [examens[0].id],
      montant: 150_000,
      priorite: 'normale',
    })

    await labo.enregistrerPaiement(interne.id!, { montant: 10_000, modePaiement: 'espece' })
    await labo.enregistrerPaiement(externe.id!, { modePaiement: 'exonere', exonere: true })

    const rows = await labo.listFacturesComptables({})

    const ligneInterne = rows.find((r) => r.id === interne.id)!
    expect(ligneInterne.patient).toBe('Amadou Diallo')
    expect(ligneInterne.patientExterne).toBe(false)
    expect(ligneInterne.montant).toBe(25_000)
    expect(ligneInterne.montantPaye).toBe(10_000)
    expect(ligneInterne.reste).toBe(15_000)
    expect(ligneInterne.statutPaiement).toBe('partiel')
    expect(ligneInterne.numero).toBe(interne.numero)

    // Patient externe : nom saisi au comptoir, aucune ligne `invoice` créée.
    const ligneExterne = rows.find((r) => r.id === externe.id)!
    expect(ligneExterne.patient).toBe('Fatou Camara')
    expect(ligneExterne.patientExterne).toBe(true)
    expect(ligneExterne.montant).toBe(150_000)
    expect(ligneExterne.reste).toBe(0)
    expect(ligneExterne.statutPaiement).toBe('exonere')

    const facturesCabinet = await db.selectFrom('invoice').select('id').execute()
    expect(facturesCabinet).toHaveLength(0)
  })

  it('filtre les factures comptables par recherche et par période', async () => {
    const examens = await labo.listExamens()
    const externe = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      examIds: [examens[0].id],
      montant: 5_000,
      priorite: 'normale',
    })

    expect((await labo.listFacturesComptables({ search: 'fatou' })).map((r) => r.id)).toEqual([
      externe.id,
    ])
    expect(await labo.listFacturesComptables({ search: 'inconnu' })).toHaveLength(0)
    // La date effective retombe sur la date de création : une borne future exclut tout.
    expect(await labo.listFacturesComptables({ dateDebut: '2099-01-01' })).toHaveLength(0)
  })

  it('refuse un encaissement qui dépasse le montant dû', async () => {
    const examens = await labo.listExamens()
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Barry',
      externePrenom: 'Mariam',
      externeSexe: 'F',
      examIds: [examens[0].id],
      montant: 100_000,
    })

    await labo.enregistrerPaiement(created.id!, {
      montant: 40_000,
      modePaiement: 'espece',
    })

    await expect(
      labo.enregistrerPaiement(created.id!, {
        montant: 70_000,
        modePaiement: 'espece',
      }),
    ).rejects.toThrow('Surpaiement refusé')

    // La transaction a bien été annulée : seul le premier règlement subsiste.
    const relu = await labo.getDetail(created.id!)
    expect(relu?.montant_paye).toBe(40_000)
    expect(relu?.statut_paiement).toBe('partiel')

    const paiements = await labo.listPaiements(created.id!)
    expect(paiements).toHaveLength(1)
  })

  it('calcule le montant depuis les prix configurés des examens', async () => {
    const examens = await labo.listExamens()
    expect(examens.length).toBeGreaterThanOrEqual(2)
    const [premier, second] = examens

    // Les prix se configurent dans « Configuration Clinique > Examens ».
    await db.updateTable('lab_exams').set({ prix: 15_000 }).where('id', '=', premier.id).execute()
    await db.updateTable('lab_exams').set({ prix: 5_000 }).where('id', '=', second.id).execute()

    // Aucun montant n'est transmis : le backend additionne les tarifs.
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Barry',
      externePrenom: 'Aissatou',
      examIds: [premier.id, second.id],
      examenId: premier.id,
    })

    expect(created.montant).toBe(20_000)
  })

  it('produit un reçu de service pour une demande interne comme externe', async () => {
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Keita',
        prenom: 'Mamadou',
        date_naissance: '1975-04-12',
        nir: 'NIR-RECU-1',
        nip: 'NIP-RECU-1',
        telephone: '+224600000010',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const examens = await labo.listExamens()
    const [premier, second] = examens
    await db.updateTable('lab_exams').set({ prix: 15_000 }).where('id', '=', premier.id).execute()
    await db.updateTable('lab_exams').set({ prix: 5_000 }).where('id', '=', second.id).execute()

    const interne = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [premier.id, second.id],
      examenId: premier.id,
    })

    const recu = await labo.getRecu(interne.id!)
    expect(recu.service).toBe('laboratoire')
    expect(recu.ref).toBe(interne.numero)
    expect(recu.origine).toBe('Interne')
    expect(recu.patientNom).toBe('Keita')
    expect(recu.patientNip).toBe('NIP-RECU-1')
    expect(recu.lignes).toHaveLength(2)
    expect(recu.lignes.map((l) => l.label)).toEqual(expect.arrayContaining([premier.name, second.name]))
    expect(recu.montantTotal).toBe(20_000)
    expect(recu.montantPaye).toBe(0)
    expect(recu.reste).toBe(0)
    expect(recu.statutPaiement).toBe('non_paye')
    // Demande interne non réglée : les honoraires sont portés au dossier patient.
    expect(recu.factureAuDossier).toBe(true)

    // Un règlement partiel se reflète immédiatement dans le reçu.
    await labo.enregistrerPaiement(interne.id!, { montant: 8_000, modePaiement: 'espece' })
    const apres = await labo.getRecu(interne.id!)
    expect(apres.factureAuDossier).toBeUndefined()
    expect(apres.montantPaye).toBe(8_000)
    expect(apres.reste).toBe(12_000)
    expect(apres.statutPaiement).toBe('partiel')
    expect(apres.paiements).toHaveLength(1)

    // Demande externe : mêmes règles, et total figé supérieur aux tarifs.
    const externe = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      externeTelephone: '+224600000011',
      prescripteurExterneNom: 'Dr Bah',
      examIds: [premier.id],
      montant: 30_000,
    })

    const recuExterne = await labo.getRecu(externe.id!)
    expect(recuExterne.origine).toBe('Externe')
    expect(recuExterne.patientNom).toBe('Camara')
    expect(recuExterne.prescripteur).toBe('Dr Bah')
    expect(recuExterne.montantTotal).toBe(30_000)
    expect(recuExterne.factureAuDossier).toBeUndefined()
    expect(recuExterne.lignes.map((l) => l.label)).toContain('Frais complémentaires')
    expect(recuExterne.reste).toBe(30_000)
  })

  it('exonère une demande externe', async () => {
    const examens = await labo.listExamens()
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Sylla',
      externePrenom: 'Aminata',
      examIds: [examens[0].id],
      montant: 80_000,
    })
    const exonere = await labo.enregistrerPaiement(created.id!, { exonere: true })
    expect(exonere.statut_paiement).toBe('exonere')
  })

  it('calcule la synthèse comptable de la période', async () => {
    const examens = await labo.listExamens()
    const examenId = examens[0].id

    const partiel = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Keita',
      externePrenom: 'Mariam',
      examIds: [examenId],
      montant: 100_000,
      plannedDate: '2026-03-15',
    })
    // Paiement partiel dans la période.
    await labo.enregistrerPaiement(partiel.id!, {
      montant: 40_000,
      modePaiement: 'espece',
      datePaiement: '2026-03-20',
    })
    // Paiement antérieur à la période : exclu de l'encaissé.
    await labo.enregistrerPaiement(partiel.id!, {
      montant: 10_000,
      modePaiement: 'espece',
      datePaiement: '2020-01-01',
    })

    const externePaye = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      examIds: [examenId],
      montant: 60_000,
      plannedDate: '2026-03-16',
    })
    await labo.enregistrerPaiement(externePaye.id!, {
      montant: 60_000,
      modePaiement: 'mobile_money',
      datePaiement: '2026-03-21',
    })

    const exonere = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Sylla',
      externePrenom: 'Aminata',
      examIds: [examenId],
      montant: 30_000,
      plannedDate: '2026-03-17',
    })
    await labo.enregistrerPaiement(exonere.id!, { exonere: true })

    const annulee = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Barry',
      externePrenom: 'Kadiatou',
      examIds: [examenId],
      montant: 999_999,
      plannedDate: '2026-03-18',
    })
    await labo.updateStatut(annulee.id!, 'annule')

    const synthese = await labo.syntheseComptable('2026-03-01', '2026-03-31')

    expect(synthese.demandes).toBe(4)
    expect(synthese.annulees).toBe(1)
    expect(synthese.realisees).toBe(0)
    expect(synthese.internes).toBe(0)
    expect(synthese.externes).toBe(4)
    expect(synthese.caFacture).toBe(190_000)
    expect(synthese.encaisse).toBe(100_000)
    expect(synthese.creances).toBe(90_000)
    expect(synthese.exonerations).toBe(30_000)
    expect(synthese.impayesCount).toBe(1)
    expect(synthese.parMode.map((m) => m.mode).sort()).toEqual(['espece', 'mobile_money'])
    expect(synthese.parMode.find((m) => m.mode === 'espece')?.montant).toBe(40_000)
    expect(synthese.paiements).toHaveLength(2)
    expect(synthese.impayes).toHaveLength(1)
    expect(synthese.impayes[0].reste).toBe(50_000)
    expect(synthese.topExamens[0].count).toBe(3)
    expect(synthese.topExamens[0].montant).toBe(190_000)
  })

  it('numérote aussi les demandes créées depuis le dossier patient', async () => {
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'Mme', nom: 'Barry', prenom: 'Kadiatou',
        date_naissance: '1992-02-02', nir: 'NIR-LABO-2', telephone: '+224600000003',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()
    const examen = await labo.listExamens()

    const service = new ExamRequestService(fakeDatasource as never)
    const entity = ExamRequestEntity.fromDto({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examen[0].id],
      examenId: examen[0].id,
    })
    const created = await service.create(entity)
    expect(created.numero).toMatch(/^LB-\d{8}-\d{4}$/)
  })

  it('refuse une demande interne sans patient', async () => {
    await expect(
      labo.createDemande({
        type: 'laboratoire',
        examIds: [1],
        examenId: 1,
      }),
    ).rejects.toThrow(/patient/i)
  })

  it('gère le stock FIFO, les alertes et les commandes fournisseurs', async () => {
    const fournisseur = await db
      .insertInto('fournisseurs')
      .values({ nom: 'Bio Réactifs SARL' } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const article = await stock.createArticle({
      nom: 'Tubes EDTA',
      categorie: 'consommable',
      uniteStock: 'tube',
      seuilAlerte: 10,
      prixAchat: 500,
    })
    expect(article.id).toBeTruthy()

    // Entrée de deux lots avec péremptions différentes.
    await stock.entreeStock({
      articleId: article.id!,
      quantite: 5,
      numeroLot: 'LOT-A',
      datePeremption: '2027-06-30',
      prixAchat: 500,
    })
    await stock.entreeStock({
      articleId: article.id!,
      quantite: 100,
      numeroLot: 'LOT-B',
      datePeremption: '2028-06-30',
      prixAchat: 500,
    })

    let rows = await stock.listArticles({ search: 'EDTA' })
    expect(rows[0].stock_total).toBe(105)

    // Le lot qui périme le plus tôt est consommé en premier (FIFO).
    await stock.sortieStock({ articleId: article.id!, quantite: 8 })
    const lots = await stock.listLots({ articleId: article.id!, includeEmpty: true })
    const lotA = lots.find((l) => l.numero_lot === 'LOT-A')
    const lotB = lots.find((l) => l.numero_lot === 'LOT-B')
    expect(lotA?.quantite_restante).toBe(0)
    expect(lotB?.quantite_restante).toBe(97)

    await expect(
      stock.sortieStock({ articleId: article.id!, quantite: 10_000 }),
    ).rejects.toThrow(/insuffisant/i)

    // Alerte sous le seuil.
    const alertes = await stock.listAlertes()
    expect(alertes.some((a) => a.id === article.id)).toBe(false)

    const commande = await stock.createCommande({
      fournisseurId: fournisseur.id,
      lignes: [{ articleId: article.id!, quantite: 20, prixUnitaire: 450 }],
    })
    expect(commande.numero).toMatch(/^LBC-\d{8}-\d{4}$/)
    expect(commande.statut).toBe('brouillon')
    expect(commande.montantTotal).toBe(9000)
    expect(commande.lignes).toHaveLength(1)

    await stock.updateStatutCommande(commande.id!, 'envoyee')

    const recu = await stock.enregistrerReception({
      commandeId: commande.id!,
      numeroBon: 'BL-001',
      lignes: [{
        ligneId: commande.lignes![0].id!,
        quantite: 20,
        numeroLot: 'LOT-C',
        datePeremption: '2029-01-31',
      }],
    })
    expect(recu.statut).toBe('livree')
    expect(recu.avancement).toBe(100)

    rows = await stock.listArticles({ search: 'EDTA' })
    expect(rows[0].stock_total).toBe(117)

    const receptions = await stock.listReceptions(commande.id!)
    expect(receptions).toHaveLength(1)
    expect(receptions[0].numeroBon).toBe('BL-001')

    const stats = await stock.stats()
    expect(stats.articles).toBeGreaterThanOrEqual(1)
    expect(stats.commandesEnCours).toBe(0)
  })

  describe('updateMontant', () => {
    const today = () => new Date().toISOString().slice(0, 10)

    async function seedPatient(nir: string, nom = 'Keita') {
      return db
        .insertInto('patient')
        .values({
          civilite: 'M',
          nom,
          prenom: 'Ibrahima',
          date_naissance: '1988-07-09',
          nir,
          telephone: '+224600000099',
        } as never)
        .returning('id')
        .executeTakeFirstOrThrow()
    }

    /** Configure le tarif du premier examen du catalogue. */
    async function seedExam(prix: number) {
      const examens = await labo.listExamens()
      const examen = examens[0]
      await db.updateTable('lab_exams').set({ prix }).where('id', '=', examen.id).execute()
      return examen
    }

    /** Demande interne dont le montant découle du tarif configuré. */
    async function createInterne(prix: number, nir = 'NIR-MONTANT-1') {
      const patient = await seedPatient(nir)
      const examen = await seedExam(prix)
      return labo.createDemande({
        type: 'laboratoire',
        patientId: patient.id,
        examIds: [examen.id],
        examenId: examen.id,
      })
    }

    /** Demande externe, sans dossier patient à semer. */
    async function createExterne(nom: string, prix: number, plannedDate?: string) {
      const examen = await seedExam(prix)
      return labo.createDemande({
        type: 'laboratoire',
        patientExterne: true,
        externeNom: nom,
        externePrenom: 'Test',
        examIds: [examen.id],
        examenId: examen.id,
        plannedDate,
      })
    }

    it('met à jour le montant et le persiste', async () => {
      const demande = await createInterne(10_000)
      expect(demande.montant).toBe(10_000)

      // Horodatage volontairement ancien pour prouver que l'écriture l'a rafraîchi.
      await db
        .updateTable('exam_requests')
        .set({ updated_at: '2000-01-01 00:00:00' })
        .where('id', '=', demande.id!)
        .execute()

      const updated = await labo.updateMontant(demande.id!, 7_500)
      expect(updated.montant).toBe(7_500)
      expect(updated.updated_at).toBeTruthy()
      expect(updated.updated_at).not.toBe('2000-01-01 00:00:00')

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(7_500)
      expect(relu?.updated_at).not.toBe('2000-01-01 00:00:00')
    })

    it('accepte un montant nul', async () => {
      const demande = await createInterne(10_000)

      const updated = await labo.updateMontant(demande.id!, 0)
      expect(updated.montant).toBe(0)

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(0)
    })

    it('refuse un montant négatif ou non fini', async () => {
      const demande = await createInterne(10_000)

      await expect(labo.updateMontant(demande.id!, -1)).rejects.toThrow(
        'Le montant doit être un nombre positif ou nul',
      )
      await expect(labo.updateMontant(demande.id!, Number.NaN)).rejects.toThrow(
        'Le montant doit être un nombre positif ou nul',
      )

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(10_000)
    })

    it('refuse un identifiant inconnu', async () => {
      await expect(labo.updateMontant(999_999, 1_000)).rejects.toThrow('Demande introuvable')
    })

    it('refuse une demande annulée', async () => {
      const demande = await createInterne(10_000)
      await labo.updateStatut(demande.id!, 'annule')

      await expect(labo.updateMontant(demande.id!, 12_000)).rejects.toThrow(
        'Une demande annulée ne peut pas être modifiée',
      )

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(10_000)
    })

    it('refuse une demande exonérée', async () => {
      const demande = await createInterne(10_000)
      await labo.enregistrerPaiement(demande.id!, { exonere: true })

      await expect(labo.updateMontant(demande.id!, 12_000)).rejects.toThrow(
        'Une demande exonérée ne peut pas être modifiée',
      )

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(10_000)
    })

    it('refuse de modifier le montant après un encaissement', async () => {
      const demande = await createInterne(10_000)
      await labo.enregistrerPaiement(demande.id!, { montant: 5_000, modePaiement: 'espece' })

      await expect(labo.updateMontant(demande.id!, 12_000)).rejects.toThrow(
        /un encaissement existe déjà/,
      )

      // Aucune écriture partielle : le montant d'origine reste en base.
      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(10_000)
      expect(relu?.montant_paye).toBe(5_000)
    })

    it('filtre sur la date planifiée ou, à défaut, la date de création', async () => {
      const jour = today()

      const sansDate = await createExterne('SansDate', 5_000)
      // La création renseigne planned_date à la date du jour.
      expect(sansDate.planned_date).toBe(jour)
      // On force NULL pour reproduire une demande importée sans date planifiée :
      // c'est ce cas que COALESCE(planned_date, date(created_at)) doit couvrir.
      await db
        .updateTable('exam_requests')
        .set({ planned_date: null })
        .where('id', '=', sansDate.id!)
        .execute()

      const passee = await createExterne('Passee', 5_000, '2020-05-10')

      const duJour = await labo.listWorklist({ dateFrom: jour, dateTo: jour })
      expect(duJour.some((r) => r.id === sansDate.id)).toBe(true)

      const periodePassee = await labo.listWorklist({ dateFrom: '2020-05-01', dateTo: '2020-05-31' })
      expect(periodePassee.some((r) => r.id === passee.id)).toBe(true)
      expect(periodePassee.some((r) => r.id === sansDate.id)).toBe(false)
    })

    it('refuse une facture soldée même sans ligne de paiement', async () => {
      const demande = await createInterne(10_000)
      await db
        .updateTable('exam_requests')
        .set({ statut_paiement: 'paye' })
        .where('id', '=', demande.id!)
        .execute()

      await expect(labo.updateMontant(demande.id!, 12_000)).rejects.toThrow(
        'Une facture soldée ne peut pas être modifiée',
      )

      const relu = await labo.getDetail(demande.id!)
      expect(relu?.montant).toBe(10_000)
    })

    it('refuse une demande qui n’est pas de type laboratoire', async () => {
      const patient = await seedPatient('NIR-MONTANT-IMG')
      const inserted = await db
        .insertInto('exam_requests')
        .values({
          patient_id: patient.id,
          type: 'imagerie',
          statut: 'en_attente',
          montant: 20_000,
        } as never)
        .returning('id')
        .executeTakeFirstOrThrow()

      await expect(labo.updateMontant(inserted.id, 5_000)).rejects.toThrow(
        'Seules les demandes de laboratoire sont facturables',
      )
    })

    it('impute le règlement d’une facture à 0 GNF sur le montant payé', async () => {
      const demande = await createInterne(10_000)
      await labo.updateMontant(demande.id!, 0)

      const updated = await labo.enregistrerPaiement(demande.id!, {
        montant: 5_000,
        modePaiement: 'espece',
      })

      expect(updated.montant).toBe(5_000)
      expect(updated.statut_paiement).toBe('paye')
    })

    it('trie par date effective (planifiée ou création)', async () => {
      const ancienne = await createExterne('Ancienne', 5_000, '2020-05-10')
      const recente = await createExterne('Recente', 5_000)

      const lignes = await labo.listWorklist({ dateFrom: '2020-05-01', dateTo: today() })
      const ids = lignes.map((r) => r.id)
      expect(ids.indexOf(recente.id)).toBeLessThan(ids.indexOf(ancienne.id))
    })
  })


  it('assemble le résultat structuré d’une demande réalisée (interne et externe)', async () => {
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Diallo',
        prenom: 'Amadou',
        date_naissance: '1980-01-01',
        nir: 'NIR-LABO-RES',
        nip: 'NIP-LABO-RES',
        telephone: '+224600000099',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const examens = await labo.listExamens()
    const examen = examens[0]
    const param = await db
      .insertInto('exam_parameters')
      .values({
        exam_id: examen.id,
        name: 'Glycémie à jeun',
        unit: 'g/L',
        input_type: 'numeric',
        reference_values: JSON.stringify({ min: 0.7, max: 1.1 }),
        sort_order: 1,
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()

    const created = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examen.id],
      examenId: examen.id,
    })
    await db
      .updateTable('exam_requests')
      .set({
        statut: 'realise',
        realized_at: '2026-01-02 09:30:00',
        validated_at: '2026-01-02 10:00:00',
        resultat: 'Glycémie contrôlée',
      } as never)
      .where('id', '=', created.id!)
      .execute()
    await db
      .insertInto('exam_results')
      .values({
        exam_request_id: created.id!,
        parameter_id: param.id,
        value: '0.95',
        is_normal: 1,
        filled_at: '2026-01-02 09:45:00',
      } as never)
      .execute()

    const resultat = await labo.getResultat(created.id!)
    expect(resultat.numero).toBe(created.numero)
    expect(resultat.patientNom).toBe('Diallo')
    expect(resultat.patientPrenom).toBe('Amadou')
    expect(resultat.patientNip).toBe('NIP-LABO-RES')
    expect(resultat.patientExterne).toBe(false)
    expect(resultat.conclusion).toBe('Glycémie contrôlée')
    expect(resultat.examens).toEqual([{ id: examen.id, name: examen.name ?? null }])
    expect(resultat.lignes).toHaveLength(1)
    expect(resultat.lignes[0]).toMatchObject({
      examName: examen.name,
      parameterName: 'Glycémie à jeun',
      value: '0.95',
      unit: 'g/L',
      isNormal: true,
    })
    expect(resultat.lignes[0].referenceValues).toEqual({ min: 0.7, max: 1.1 })

    const externe = await labo.createDemande({
      type: 'laboratoire',
      patientExterne: true,
      externeNom: 'Camara',
      externePrenom: 'Fatou',
      externeDateNaissance: '1990-03-04',
      externeTelephone: '+224600000003',
      prescripteurExterneNom: 'Dr Bah',
      prescripteurExterneStructure: 'Cabinet Espoir',
      examIds: [examen.id],
    })
    const resultatExterne = await labo.getResultat(externe.id!)
    expect(resultatExterne.patientExterne).toBe(true)
    expect(resultatExterne.patientNom).toBe('Camara')
    expect(resultatExterne.patientPrenom).toBe('Fatou')
    expect(resultatExterne.patientNip).toBeNull()
    expect(resultatExterne.prescripteur).toBe('Dr Bah')
    expect(resultatExterne.prescripteurStructure).toBe('Cabinet Espoir')
    expect(resultatExterne.lignes).toEqual([])

    await expect(labo.getResultat(999999)).rejects.toThrow('Demande introuvable')
  })
  it('enregistre le réalisateur au passage réalisé et l’affiche dans le reçu', async () => {
    const user = await db
      .insertInto('user')
      .values({
        nom: 'Bah',
        prenom: 'Aïcha',
        email: 'aicha.bah@cde.test',
        password_hash: 'hash',
        role: 'MEDECIN',
      } as never)
      .returning(['id', 'nom', 'prenom'])
      .executeTakeFirstOrThrow()
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Diallo',
        prenom: 'Amadou',
        date_naissance: '1980-01-01',
        nir: 'NIR-LABO-REAL',
        telephone: '+224600000044',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()
    const examens = await labo.listExamens()
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examens[0].id],
      examenId: examens[0].id,
    })
    await labo.updateStatut(created.id!, 'en_cours')
    const realise = await labo.updateStatut(created.id!, 'realise', user.id)
    expect(realise.realized_by).toBe(user.id)
    const detail = await labo.getDetail(created.id!)
    expect(detail?.realized_by).toBe(user.id)
    const expected = ((user.prenom ?? '') + ' ' + (user.nom ?? '').toUpperCase()).trim()
    expect(detail?.realized_by_nom).toBe(expected)
    const recu = await labo.getRecu(created.id!)
    expect(recu.realisateur).toBe(expected)
  })

  it('applique une remise en pourcentage au net dû et à la comptabilité', async () => {
    const patient = await db
      .insertInto('patient')
      .values({
        civilite: 'M',
        nom: 'Diallo',
        prenom: 'Amadou',
        date_naissance: '1980-01-01',
        nir: 'NIR-LABO-REMISE',
        telephone: '+224600000055',
      } as never)
      .returning('id')
      .executeTakeFirstOrThrow()
    const examens = await labo.listExamens()
    const created = await labo.createDemande({
      type: 'laboratoire',
      patientId: patient.id,
      examIds: [examens[0].id],
      examenId: examens[0].id,
    })
    const updated = await labo.updateMontant(created.id!, 12_000, 10)
    expect(updated.montant).toBe(10_800)
    expect(updated.montant_brut).toBe(12_000)
    expect(updated.remise_pct).toBe(10)

    const recu = await labo.getRecu(created.id!)
    expect(recu.montantTotal).toBe(10_800)
    expect(recu.montantBrut).toBe(12_000)
    expect(recu.remisePct).toBe(10)

    await expect(
      labo.enregistrerPaiement(created.id!, { montant: 10_900, modePaiement: 'espece' }),
    ).rejects.toThrow(/Surpaiement/)
    const paid = await labo.enregistrerPaiement(created.id!, { montant: 10_800, modePaiement: 'espece' })
    expect(paid.statut_paiement).toBe('paye')

    await expect(labo.updateMontant(created.id!, 12_000, 101)).rejects.toThrow(/remise/i)
    const facture = (await labo.listFacturesComptables({})).find((f) => f.id === created.id!)
    expect(facture).toMatchObject({ montant: 10_800, montantBrut: 12_000, remisePct: 10, reste: 0 })
    const synthese = await labo.syntheseComptable()
    expect(synthese.remises).toBeGreaterThanOrEqual(1_200)
    expect(synthese.caFacture).toBeGreaterThanOrEqual(10_800)
  })

})
