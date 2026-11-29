# Bon de commande laboratoire imprimable — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre l'aperçu, l'impression et le téléchargement PDF du bon de commande fournisseur du laboratoire, sans prix ni montant, comme en Pharmacie.

**Architecture:** Variante `laboratoire` du template `generateBonCommandeHtml` existant (en-tête/signatures/CSS partagés) ; deux méthodes dans `ExportService` ; deux canaux IPC protégés ; bouton dans le dialog détail de `LaboratoireCommandeTab.vue`.

**Tech Stack:** Electron IPC, Vue 3, TypeScript, Element Plus, Vitest.

---

## Faits vérifiés à ne pas redécouvrir

- `electron/export-templates.ts` : `generateMedicalHeader()` lignes 10-49, `generateFooter()` ligne 52, `escapeHtml()` fonction locale ligne 4489, `num()`/`frDate()` lignes 4108-4117, `commandeStatutLabel` importé ligne 2. `BonCommandeLigneTemplate` lignes 4084-4094 ; `BonCommandeTemplateData` lignes 4096-4106 ; `generateBonCommandeHtml` lignes 4124-4278 (7 colonnes, `TOTAUX`, A4 paysage, `@media screen`).
- `BonCommandeTemplateData` : `numero, dateCommande, datePrevue?, periode?, urgence?, statut?, fournisseurNom?, notes?, lignes[]`.
- `electron/dto/laboratoire.dto.ts` (vérifié) :
  - `LaboCommandeDto` : `id?, numero?, fournisseurId?, fournisseurNom?, statut?, dateCommande?, dateLivraisonPrevue?, montantTotal?, notes?, createdBy?, createdAt?, updatedAt?, lignes?, avancement?`.
  - `LaboCommandeLigneDto` : `id?, commandeId?, articleId?, articleNom?, uniteStock?, quantite?, quantiteRecue?, prixUnitaire?, montantLigne?`.
  - **Écart constaté : `code` et `categorie` n'existent PAS encore sur la ligne de commande.** Ils existent en revanche comme colonnes réelles de `labo_articles` (`electron/entities/laboratoire.entity.ts:16-18` : `code`, `nom`, `categorie`, `unite_stock`). La Tâche 2 les expose via l'`getCommande` existant, **sans migration de données** (aucune colonne à créer).
- `electron/services/laboratoire-stock.service.ts:366-391` : `getCommande(id)` joint `fournisseurs` et `labo_commande_lignes` + `labo_articles`, puis `LaboCommandeLigneEntity.toDto(...)`. Noms exacts des champs sélectionnés : `article_nom`, `unite_stock`. Les alias ajoutés sont `article_code`, `article_categorie`.
- `electron/utils/commande-statut.ts` traduit déjà `brouillon/envoyee/partielle/livree/cloturee/annulee` → `Brouillon/Envoyée/Partielle/Livrée/Clôturée/Annulée`. Aucun changement nécessaire.
- `electron/services/export.service.ts` : constructeur lignes 109-125, injections optionnelles en fin de liste ; `previewBonCommandeHtml` lignes 451-483 ; `exportBonCommandePdf` lignes 485-501 ; `generatePdf(html, margins, { landscape, pageSize })` lignes 1346-1376 ; `saveFile(buffer, defaultName, filters)` lignes 1378-1390.
- `electron/handlers/export.handler.ts:116-124` : canaux pharmacie ; `createHandler(canal, fn, { roles })` (`electron/utils/create-handler.ts:31-44`).
- `electron/utils/authorization.ts` : `PHARMACY_ORDER_ROLES` ligne 25, `LABO_REQUEST_ROLES` ligne 37, `LABO_VALIDATE_ROLES` ligne 43.
- `src/components/laboratoire/LaboratoireCommandeTab.vue` (486 lignes) : dialog détail lignes 162-219, footer lignes 209-218, script lignes 264-460, `computed` déjà importé ligne 265.
- `src/components/common/HtmlPreviewDialog.vue` : props `title`, `channel`, `downloadChannel`, `params`, `orientation` ; `defineExpose({ open })` ligne 236 ; boutons Imprimer / Télécharger PDF intégrés.
- Modèle pharmacie : `src/components/pharmacie/CommandeDetailDialog.vue:189-209`.
- Conventions : préfixe CSS `cde-` dans l'UI, `escapeHtml` systématique dans les templates, `container.resolve`, `ipcInvoke`, pas de serveur Express/HTTP, pas de migration de données.
- **Ne jamais ajouter de prix, de `GNF`, de `montant` ni de libellé financier dans le document imprimé.** Seul le total des quantités (`TOTAL QUANTITÉ`) est autorisé. L'UI de gestion des commandes garde ses montants ; seul le document fournisseur en est dépourvu.
- **Ne pas créer d'onglet Catalogue** (l'onglet Stock gère déjà les articles de laboratoire). **Bon de réception laboratoire hors périmètre.**
- Aucune commande `git add` / `git commit` dans ce plan.

---

## Tâche 1 — Variante laboratoire du template

**Fichiers modifiés :**
- `electron/export-templates.ts` (ajout des types labo, extraction du rendu partagé, variante de tableau, wrapper public)
- `electron/services/__tests__/export-bon-commande-labo.spec.ts` (nouveau)

### Étape 1 — Écrire le test qui échoue

Créer `electron/services/__tests__/export-bon-commande-labo.spec.ts` avec exactement :

```ts
import { describe, expect, it } from 'vitest'
import { generateBonCommandeHtml, generateBonCommandeLaboHtml } from '../../export-templates'

const hospital = { name: 'Clinique CDE', address: 'Ratoma', city: 'Conakry', phone: '620000000' }

const laboHtml = generateBonCommandeLaboHtml({
  commande: {
    numero: 'BCL-20261022-0007',
    dateCommande: '2026-10-22',
    datePrevue: '2026-11-03',
    statut: 'envoyee',
    fournisseurNom: 'Laboratoire Sainte-Marie SARL',
    notes: 'Livraison au magasin central',
    lignes: [
      {
        code: 'REA-012',
        article: 'Réactif Glucose oxydase',
        categorie: 'reactif',
        unite: 'flacon',
        quantiteCommandee: 25,
      },
      {
        code: 'CON-004',
        article: 'Pointes de pipette 200 µL',
        categorie: 'consommable',
        unite: 'boîte',
        quantiteCommandee: 10,
      },
    ],
  },
  hospital,
  logoBase64: null,
  generatedAt: '22/10/2026 09:15',
})

describe('generateBonCommandeLaboHtml', () => {
  it('affiche les six colonnes labo et aucune colonne pharmacie', () => {
    expect(laboHtml).toContain('<th class="center">N°</th>')
    expect(laboHtml).toContain('<th>Code</th>')
    expect(laboHtml).toContain('<th>Article</th>')
    expect(laboHtml).toContain('<th>Catégorie</th>')
    expect(laboHtml).toContain('<th class="center">Unité</th>')
    expect(laboHtml).toContain('<th class="center">Quantité</th>')
    expect((laboHtml.match(/<th[ >]/g) ?? []).length).toBe(6)

    expect(laboHtml).not.toContain('<th>DCI</th>')
    expect(laboHtml).not.toContain('<th>Forme</th>')
    expect(laboHtml).not.toContain('<th>Dosage</th>')
    expect(laboHtml).not.toContain('<th>Conditionnement</th>')
    expect(laboHtml).not.toContain('Quantité commandée')

    expect(laboHtml).toContain('REA-012')
    expect(laboHtml).toContain('Réactif Glucose oxydase')
    expect(laboHtml).toContain('Réactif')
    expect(laboHtml).toContain('flacon')
    expect(laboHtml).toContain('CON-004')
    expect(laboHtml).toContain('Pointes de pipette 200 µL')
    expect(laboHtml).toContain('Consommable')
    expect(laboHtml).toContain('boîte')
  })

  it('ne contient aucun prix, montant ni total financier', () => {
    // Le total de quantité reste autorisé ; les totaux financiers sont interdits.
    expect(laboHtml).toContain('TOTAL QUANTITÉ')
    expect(laboHtml).toContain('35')
    expect(laboHtml).not.toContain('TOTAUX')
    expect(laboHtml).not.toMatch(/prix|montant|GNF|P\.U\./i)
    expect(laboHtml).not.toContain('500 000')
  })

  it('partage en-tête, métadonnées, signatures, pied de page et CSS A4 paysage', () => {
    expect(laboHtml).toContain('RÉPUBLIQUE DE GUINÉE')
    expect(laboHtml).toContain('Clinique CDE')
    expect(laboHtml).toContain('BON DE COMMANDE')
    expect(laboHtml).toContain('BCL-20261022-0007')
    expect(laboHtml).toContain('Document généré par CDE')
    expect(laboHtml).toContain('size: A4 landscape')
    expect(laboHtml).toContain('@media screen')
    expect(laboHtml).toContain('table-layout: fixed')
    expect(laboHtml).toContain('22/10/2026')
    expect(laboHtml).toContain('03/11/2026')
    expect(laboHtml).toContain('Pharmacien chef')
    expect(laboHtml).toContain('Directeur de l’établissement')
    expect(laboHtml).toContain('Visa DPS-DCS')
    expect(laboHtml).toContain('Cachet et signature')
    expect(laboHtml).toContain('Livraison au magasin central')
  })

  it('adresse le bon au fournisseur réel et traduit le statut', () => {
    expect(laboHtml).toContain('Laboratoire Sainte-Marie SARL')
    expect(laboHtml).not.toContain('Pharmacie Centrale de Guinée')
    expect(laboHtml).toContain('Envoyée')
    expect(laboHtml).not.toContain('>envoyee<')
  })

  it('échappe les données saisies', () => {
    const malicious = generateBonCommandeLaboHtml({
      commande: {
        numero: 'BCL-1',
        dateCommande: '2026-10-22',
        fournisseurNom: '<script>alert(1)</script>',
        lignes: [{ code: '<b>x</b>', article: '<img src=x onerror=alert(1)>', categorie: '<i>c</i>', quantiteCommandee: 1 }],
      },
      hospital: {},
      logoBase64: null,
    })
    expect(malicious).not.toContain('<script>alert(1)</script>')
    expect(malicious).not.toContain('<img src=x')
    expect(malicious).not.toContain('<b>x</b>')
    expect(malicious).not.toContain('<i>c</i>')
    expect(malicious).toContain('&lt;script&gt;')
  })
})

describe('non-régression du bon de commande pharmacie', () => {
  const pharmacieHtml = generateBonCommandeHtml({
    commande: {
      numero: 'BC-20261024-0001',
      dateCommande: '2026-10-24',
      statut: 'envoyee',
      fournisseurNom: 'Pharmacie Centrale de Guinée (PCG)',
      lignes: [{ designation: 'Metformine', forme: 'Comprimé', dosage: '500 mg', conditionnement: 'Boîte de 30', unite: 'cp', quantiteCommandee: 200 }],
    },
    hospital,
    logoBase64: null,
  })

  it('garde ses sept colonnes d’origine et son TOTAUX', () => {
    expect((pharmacieHtml.match(/<th[ >]/g) ?? []).length).toBe(7)
    expect(pharmacieHtml).toContain('<th>DCI</th>')
    expect(pharmacieHtml).toContain('<th>Forme</th>')
    expect(pharmacieHtml).toContain('<th>Dosage</th>')
    expect(pharmacieHtml).toContain('<th>Conditionnement</th>')
    expect(pharmacieHtml).toContain('Quantité commandée')
    expect(pharmacieHtml).toContain('TOTAUX')
    expect(pharmacieHtml).not.toContain('<th>Code</th>')
    expect(pharmacieHtml).not.toContain('<th>Catégorie</th>')
    expect(pharmacieHtml).not.toMatch(/prix|montant|GNF/i)
  })
})
```

Commande :

```bash
npx vitest run electron/services/__tests__/export-bon-commande-labo.spec.ts
```

Échec attendu : `The requested module '/electron/export-templates.ts' does not provide an export named 'generateBonCommandeLaboHtml'` (ou erreur d'import équivalente). Les 6 tests échouent.

### Étape 2 — Implémenter la variante dans `electron/export-templates.ts`

#### 2a. Étendre le type de ligne partagé

Remplacer le bloc exact :

```ts
export interface BonCommandeLigneTemplate {
  designation: string
  forme?: string | null
  dosage?: string | null
  conditionnement?: string | null
  unite?: string | null
  cmm?: number | null
  stockRestant?: number | null
  quantiteCommandee: number
  quantiteLivree?: number | null
}
```

par :

```ts
export interface BonCommandeLigneTemplate {
  designation: string
  forme?: string | null
  dosage?: string | null
  conditionnement?: string | null
  unite?: string | null
  cmm?: number | null
  stockRestant?: number | null
  quantiteCommandee: number
  quantiteLivree?: number | null
  /** Variante laboratoire uniquement : code de l'article. */
  code?: string | null
  /** Variante laboratoire uniquement : catégorie de l'article. */
  categorie?: string | null
}
```

#### 2b. Remplacer intégralement le bloc lignes 4119-4278

Repérer le commentaire qui commence par `/**` et `Bon de commande pharmacie — document sans aucun prix ni montant.` et remplacer **tout** ce bloc (commentaire + `generateBonCommandeHtml` jusqu'à son `}` final, juste avant `export interface BonReceptionLigneTemplate`) par le code complet ci-dessous. Le CSS, l'en-tête, les métadonnées, les observations, les signatures et le pied de page sont conservés à l'identique ; seul le `<table>` est conditionné par `variant`.

```ts
/**
 * Bons de commande fournisseur — documents sans aucun prix ni montant.
 *
 * Deux variantes partagent le même rendu (en-tête, métadonnées, observations,
 * signatures, pied de page, CSS A4 paysage) :
 *  - `pharmacie` : DCI / Forme / Dosage / Conditionnement / Unité / Quantité ;
 *  - `laboratoire` : Code / Article / Catégorie / Unité / Quantité.
 */
export interface BonCommandeLaboLigneTemplate {
  code?: string | null
  article: string
  categorie?: string | null
  unite?: string | null
  quantiteCommandee: number
}

export interface BonCommandeLaboTemplateData extends Omit<BonCommandeTemplateData, 'lignes'> {
  lignes: BonCommandeLaboLigneTemplate[]
}

interface BonCommandeRenderParams {
  hospital: { name?: string; address?: string; phone?: string; email?: string; regNumber?: string; city?: string }
  logoBase64: string | null
  generatedAt?: string
}

const LABO_CATEGORIE_LABELS: Record<string, string> = {
  reactif: 'Réactif',
  consommable: 'Consommable',
  milieu: 'Milieu de culture',
  kit: 'Kit',
  autre: 'Autre',
}

function laboCategorieLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return LABO_CATEGORIE_LABELS[value] ?? value
}

function renderBonCommandeDocument(
  commande: BonCommandeTemplateData,
  params: BonCommandeRenderParams,
  variant: 'pharmacie' | 'laboratoire',
): string {
  const { hospital, logoBase64 } = params
  const generatedAt = params.generatedAt
    ?? new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

  const totalCommandee = commande.lignes.reduce((sum, l) => sum + Number(l.quantiteCommandee ?? 0), 0)

  const rows = variant === 'laboratoire'
    ? commande.lignes.map((l, index) => `
    <tr${index % 2 === 1 ? ' class="alt"' : ''}>
      <td class="center">${index + 1}</td>
      <td>${escapeHtml(l.code || '—')}</td>
      <td><strong>${escapeHtml(l.designation)}</strong></td>
      <td>${escapeHtml(laboCategorieLabel(l.categorie))}</td>
      <td class="center">${escapeHtml(l.unite || '—')}</td>
      <td class="center strong">${num(l.quantiteCommandee)}</td>
    </tr>`).join('')
    : commande.lignes.map((l, index) => `
    <tr${index % 2 === 1 ? ' class="alt"' : ''}>
      <td class="center">${index + 1}</td>
      <td><strong>${escapeHtml(l.designation)}</strong></td>
      <td>${escapeHtml(l.forme || '—')}</td>
      <td>${escapeHtml(l.dosage || '—')}</td>
      <td>${escapeHtml(l.conditionnement || '—')}</td>
      <td class="center">${escapeHtml(l.unite || '—')}</td>
      <td class="center strong">${num(l.quantiteCommandee)}</td>
    </tr>`).join('')

  const tableColumns = variant === 'laboratoire'
    ? `    <colgroup>
      <col style="width:6%" />
      <col style="width:18%" />
      <col style="width:34%" />
      <col style="width:18%" />
      <col style="width:10%" />
      <col style="width:14%" />
    </colgroup>
    <thead>
      <tr>
        <th class="center">N°</th>
        <th>Code</th>
        <th>Article</th>
        <th>Catégorie</th>
        <th class="center">Unité</th>
        <th class="center">Quantité</th>
      </tr>
    </thead>`
    : `    <colgroup>
      <col style="width:5%" />
      <col style="width:29%" />
      <col style="width:12%" />
      <col style="width:12%" />
      <col style="width:20%" />
      <col style="width:8%" />
      <col style="width:14%" />
    </colgroup>
    <thead>
      <tr>
        <th class="center">N°</th>
        <th>DCI</th>
        <th>Forme</th>
        <th>Dosage</th>
        <th>Conditionnement</th>
        <th class="center">Unité</th>
        <th class="center">Quantité commandée</th>
      </tr>
    </thead>`

  const emptyRow = variant === 'laboratoire'
    ? '<tr><td colspan="6" class="center" style="padding:14px;color:#6b7280;">Aucune ligne</td></tr>'
    : '<tr><td colspan="7" class="center" style="padding:14px;color:#6b7280;">Aucune ligne</td></tr>'

  const totalRow = variant === 'laboratoire'
    ? `<tr>
        <td colspan="5" class="right">TOTAL QUANTITÉ</td>
        <td class="center">${num(totalCommandee)}</td>
      </tr>`
    : `<tr>
        <td colspan="6" class="right">TOTAUX</td>
        <td class="center">${num(totalCommandee)}</td>
      </tr>`

  const urgence = commande.urgence
    ? '<span class="badge badge--urgent">URGENT</span>'
    : '<span class="badge badge--normal">NORMAL</span>'

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>Bon de commande ${escapeHtml(commande.numero)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm 12mm 18mm 12mm;
    @bottom-center { content: "— Page " counter(page) " / " counter(pages) " —"; font-family: 'Segoe UI', Arial, sans-serif; font-size: 9px; color: #888; } }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; font-size: 10px; color: #222; line-height: 1.4; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* Aperçu écran : l'iframe n'applique pas les marges @page (impression
     uniquement) → sans ce padding, le contenu touche les bords et les textes
     alignés à droite sont rognés. */
  @media screen { body { padding: 12mm 12mm 18mm; } }
  .republique { text-align: center; margin-bottom: 4px; }
  .rep-devise { font-size: 13px; font-weight: 700; letter-spacing: 1.5px; color: #0b3b6b; }
  .rep-devise-sub { font-size: 10px; font-weight: 600; color: #555; letter-spacing: .8px; }
  .separator { text-align: center; font-size: 11px; color: #999; margin: 4px 0; }
  .header { display: flex; align-items: center; margin: 6px 0 4px; }
  .header-text { flex: 1; }
  .institution-name { font-size: 16px; font-weight: 700; color: #0b3b6b; }
  .institution-addr, .institution-contact, .institution-reg { font-size: 10px; color: #555; margin-top: 1px; }
  .doc-title-block { margin: 8px 0 10px; display: flex; justify-content: space-between; align-items: baseline; }
  .doc-title { font-size: 16px; font-weight: 800; color: #0b3b6b; letter-spacing: 1.5px; }
  .doc-meta { text-align: right; font-size: 9px; color: #777; line-height: 1.6; }
  .doc-ref { display: block; font-family: 'Courier New', Courier, monospace; font-weight: 600; color: #555; }
  .doc-date { display: block; }
  .recipient { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; border: 1px solid #cfd9e6; background: #f4f7fb; border-radius: 6px; padding: 6px 10px; margin-bottom: 8px; font-size: 9.5px; }
  .recipient__label { font-size: 8px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: #6b7280; }
  .recipient__name { font-weight: 800; color: #0b3b6b; }
  .meta { display: flex; gap: 8px; margin-bottom: 10px; }
  .meta__box { flex: 1; min-width: 0; border: 1px solid #cfd9e6; border-radius: 6px; padding: 6px 9px; }
  .meta__label { font-size: 8px; font-weight: 700; letter-spacing: .4px; text-transform: uppercase; color: #6b7280; }
  .meta__value { margin-top: 2px; font-size: 10px; font-weight: 700; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badge { display: inline-block; padding: 1px 8px; border-radius: 10px; font-weight: 700; font-size: 8.5px; }
  .badge--urgent { background: #fee2e2; color: #991b1b; }
  .badge--normal { background: #dcfce7; color: #166534; }
  table.doc-table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 2px; }
  .doc-table thead { display: table-header-group; }
  .doc-table th { background: #0b3b6b; color: #fff; font-size: 8.5px; font-weight: 700; line-height: 1.25; letter-spacing: .2px; text-transform: uppercase; text-align: left; vertical-align: middle; padding: 6px 4px; border: 1px solid #0a2f55; overflow-wrap: anywhere; }
  .doc-table td { padding: 6px 5px; border: 1px solid #d7dee8; vertical-align: middle; font-size: 9.5px; overflow-wrap: anywhere; }
  .doc-table tbody tr.alt td { background: #f5f8fc; }
  .doc-table .center { text-align: center; }
  .doc-table .right { text-align: right; }
  .doc-table .strong { font-weight: 700; }
  .doc-table tfoot td { padding: 6px 5px; background: #eef4fb; border: 1px solid #d7dee8; font-weight: 700; }
  .notes { margin-top: 10px; border: 1px solid #cfd9e6; border-radius: 6px; padding: 7px 10px; min-height: 34px; font-size: 9.5px; }
  .notes__label { margin-bottom: 3px; font-size: 8px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: #6b7280; }
  .signatures { display: flex; justify-content: space-between; gap: 20px; margin-top: 26px; }
  .signature { flex: 1; text-align: center; font-size: 9px; }
  .signature__line { margin-top: 30px; padding-top: 4px; border-top: 1px solid #374151; font-weight: 700; color: #111827; }
  .signature__stamp { margin-top: 6px; font-size: 8px; font-style: italic; color: #6b7280; }
  .footer { margin-top: 18px; padding-top: 6px; border-top: 1px solid #ddd; text-align: center; font-size: 8px; color: #aaa; }
  .generated { margin-top: 6px; text-align: right; font-size: 8px; color: #888; }
  @media print { body { margin: 0; padding: 0; } thead { display: table-header-group; } tr { page-break-inside: avoid; } }
</style>
</head>
<body>
  ${generateMedicalHeader(hospital, logoBase64, 'BON DE COMMANDE', commande.numero)}

  <div class="recipient">
    <span class="recipient__label">Destinataire</span>
    <span class="recipient__name">${escapeHtml(commande.fournisseurNom || '—')}</span>
  </div>

  <div class="meta">
    <div class="meta__box"><div class="meta__label">Date de commande</div><div class="meta__value">${frDate(commande.dateCommande)}</div></div>
    <div class="meta__box"><div class="meta__label">Date prévue</div><div class="meta__value">${frDate(commande.datePrevue)}</div></div>
    <div class="meta__box"><div class="meta__label">Période</div><div class="meta__value">${escapeHtml(commande.periode || '—')}</div></div>
    <div class="meta__box"><div class="meta__label">Priorité</div><div class="meta__value">${urgence}</div></div>
    <div class="meta__box"><div class="meta__label">Statut</div><div class="meta__value">${escapeHtml(commandeStatutLabel(commande.statut))}</div></div>
  </div>

  <table class="doc-table">
    ${tableColumns}
    <tbody>
      ${rows || emptyRow}
    </tbody>
    <tfoot>
      ${totalRow}
    </tfoot>
  </table>

  <div class="notes">
    <div class="notes__label">Observations</div>
    <div>${escapeHtml(commande.notes || '—')}</div>
  </div>

  <div class="signatures">
    <div class="signature">
      <div class="signature__line">Pharmacien chef</div>
    </div>
    <div class="signature">
      <div class="signature__line">Directeur de l’établissement</div>
    </div>
    <div class="signature">
      <div class="signature__line">Visa DPS-DCS</div>
      <div class="signature__stamp">Cachet et signature</div>
    </div>
  </div>

  ${generateFooter()}
  <div class="generated">Document généré le ${escapeHtml(generatedAt)}</div>
</body>
</html>`
}

export function generateBonCommandeHtml(params: {
  commande: BonCommandeTemplateData
  hospital: { name?: string; address?: string; phone?: string; email?: string; regNumber?: string; city?: string }
  logoBase64: string | null
  generatedAt?: string
}): string {
  return renderBonCommandeDocument(params.commande, params, 'pharmacie')
}

export function generateBonCommandeLaboHtml(params: {
  commande: BonCommandeLaboTemplateData
  hospital: { name?: string; address?: string; phone?: string; email?: string; regNumber?: string; city?: string }
  logoBase64: string | null
  generatedAt?: string
}): string {
  return renderBonCommandeDocument({
    numero: params.commande.numero,
    dateCommande: params.commande.dateCommande,
    datePrevue: params.commande.datePrevue,
    periode: params.commande.periode,
    urgence: params.commande.urgence,
    statut: params.commande.statut,
    fournisseurNom: params.commande.fournisseurNom,
    notes: params.commande.notes,
    lignes: params.commande.lignes.map((ligne) => ({
      designation: ligne.article,
      code: ligne.code,
      categorie: ligne.categorie,
      unite: ligne.unite,
      quantiteCommandee: ligne.quantiteCommandee,
    })),
  }, params, 'laboratoire')
}
```

Notes d'implémentation :
- La signature publique de `generateBonCommandeHtml` reste strictement inchangée (les appels pharmacie existants ne bougent pas).
- `article` est mappé sur `designation` : le champ de libellé est ainsi partagé sans dupliquer le type de ligne.
- Aucun champ `prixUnitaire`, `montantLigne` ou `montantTotal` n'entre dans le rendu.
- Si une catégorie inconnue arrive en base, `laboCategorieLabel()` renvoie la valeur brute, passée ensuite dans `escapeHtml()`.

### Étape 3 — Vérifier la Tâche 1

```bash
npx vitest run electron/services/__tests__/export-bon-commande-labo.spec.ts electron/services/__tests__/export-commande.spec.ts
```

Succès attendu : 2 fichiers, 11 tests (6 nouveaux + 5 existants) verts, aucune régression pharmacie.

---

## Tâche 2 — Service, rôles et canaux IPC

**Fichiers modifiés :**
- `electron/dto/laboratoire.dto.ts` (exposer `code` / `categorie` sur la ligne)
- `electron/entities/laboratoire.entity.ts` (mapper les alias SQL)
- `electron/services/laboratoire-stock.service.ts` (sélectionner `code` / `categorie` dans `getCommande`)
- `electron/services/export.service.ts` (injection + 2 méthodes)
- `electron/utils/authorization.ts` (`LABO_ORDER_ROLES`)
- `electron/handlers/export.handler.ts` (2 canaux)
- `electron/services/__tests__/export-labo-commande.service.spec.ts` (nouveau)
- `electron/handlers/__tests__/export.handler.spec.ts` (tests ajoutés)

### Étape 1 — Écrire les tests qui échouent

#### 1a. Créer `electron/services/__tests__/export-labo-commande.service.spec.ts`

```ts
import 'reflect-metadata'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pdfState = vi.hoisted(() => ({ html: '', savedPath: '' }))

vi.mock('electron', async () => {
  const nodeFs = await import('node:fs')
  return {
    BrowserWindow: class {
      webContents: any

      constructor() {
        const callbacks = new Map<string, Array<() => void>>()
        this.webContents = {
          once: (event: string, cb: () => void) => {
            callbacks.set(event, [...(callbacks.get(event) ?? []), cb])
          },
          printToPDF: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4-mock')),
        }
        ;(this as any).loadFile = vi.fn(async (filePath: string) => {
          pdfState.html = nodeFs.readFileSync(filePath, 'utf8')
          setTimeout(() => callbacks.get('did-finish-load')?.forEach((cb) => cb()), 0)
        })
        ;(this as any).close = vi.fn()
      }
    },
    dialog: { showSaveDialog: vi.fn(async () => ({ canceled: false, filePath: pdfState.savedPath })) },
    app: { getPath: () => '/tmp' },
  }
})

import { dialog } from 'electron'
import type { AuthService } from '../auth.service'
import type { SettingsService } from '../settings.service'
import type { LogoService } from '../logo.service'
import type { PatientExportService } from '../patient-export.service'
import type { PatientService } from '../patient.service'
import type { ClinicalDocumentService } from '../clinical-document.service'
import type { PrescriptionService } from '../prescription.service'
import type { ExamRequestService } from '../exam-request.service'
import type { InvoiceService } from '../invoice.service'
import type { LaboratoireStockService } from '../laboratoire-stock.service'
import { ExportService } from '../export.service'
import { LaboCommandeLigneEntity } from '../../entities/laboratoire.entity'

const commandeLabo = {
  id: 9,
  numero: 'BCL-2026-0009',
  fournisseurNom: 'LaboFournisseur SARL',
  statut: 'envoyee' as const,
  dateCommande: '2026-11-20',
  dateLivraisonPrevue: '2026-11-28',
  notes: 'Livraison au magasin',
  montantTotal: 1_250_000,
  lignes: [
    {
      id: 1,
      articleId: 3,
      articleNom: 'Réactif Glucose',
      code: 'REA-012',
      categorie: 'reactif' as const,
      uniteStock: 'flacon',
      quantite: 25,
      quantiteRecue: 0,
      prixUnitaire: 50_000,
      montantLigne: 1_250_000,
    },
  ],
}

function buildService(mockLaboStock?: { getCommande: ReturnType<typeof vi.fn> }): ExportService {
  return new ExportService(
    {} as AuthService,
    { getHospitalInfo: vi.fn().mockResolvedValue({ name: 'Clinique CDE', city: 'Conakry' }) } as unknown as SettingsService,
    { getLogoBase64: vi.fn().mockResolvedValue(null) } as unknown as LogoService,
    {} as PatientExportService,
    {} as PatientService,
    {} as ClinicalDocumentService,
    {} as PrescriptionService,
    {} as ExamRequestService,
    {} as InvoiceService,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    mockLaboStock as unknown as LaboratoireStockService | undefined,
  )
}

describe('ExportService — bon de commande laboratoire', () => {
  let getCommande: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    pdfState.html = ''
    pdfState.savedPath = path.join(os.tmpdir(), 'cde-labo-bc-test.pdf')
    getCommande = vi.fn().mockResolvedValue(commandeLabo)
  })

  afterEach(() => {
    try {
      if (fs.existsSync(pdfState.savedPath)) fs.unlinkSync(pdfState.savedPath)
    } catch { /* nettoyage best-effort */ }
  })

  it('previewBonCommandeLaboHtml mappe code/article/catégorie/unité/quantité sans prix', async () => {
    const service = buildService({ getCommande })

    const html = await service.previewBonCommandeLaboHtml(9)

    expect(getCommande).toHaveBeenCalledWith(9)
    expect(html).toContain('BCL-2026-0009')
    expect(html).toContain('LaboFournisseur SARL')
    expect(html).toContain('Envoyée')
    expect(html).toContain('REA-012')
    expect(html).toContain('Réactif Glucose')
    expect(html).toContain('Réactif')
    expect(html).toContain('flacon')
    expect(html).toContain('25')
    expect(html).not.toMatch(/prix|montant|GNF/i)
    expect(html).not.toContain('1 250 000')
  })

  it('previewBonCommandeLaboHtml refuse un service absent', async () => {
    await expect(buildService().previewBonCommandeLaboHtml(9))
      .rejects.toThrow(/Service commandes laboratoire indisponible/)
  })

  it('exportBonCommandeLaboPdf imprime en paysage et enregistre le PDF', async () => {
    const service = buildService({ getCommande })

    const savedPath = await service.exportBonCommandeLaboPdf(9)

    expect(savedPath).toBe(pdfState.savedPath)
    expect(dialog.showSaveDialog).toHaveBeenCalledWith(expect.objectContaining({
      defaultPath: path.join('/tmp', 'bon-commande-labo-BCL-2026-0009.pdf'),
    }))
    expect(pdfState.html).toContain('<th>Code</th>')
    expect(pdfState.html).toContain('<th>Article</th>')
    expect(pdfState.html).toContain('size: A4 landscape')
  })
})

describe('LaboCommandeLigneEntity.toDto', () => {
  it('expose code et categorie sans supprimer les champs de prix du DTO métier', () => {
    const dto = LaboCommandeLigneEntity.toDto({
      id: 1,
      commande_id: 9,
      article_id: 3,
      article_nom: 'Réactif Glucose',
      unite_stock: 'flacon',
      article_code: 'REA-012',
      article_categorie: 'reactif',
      quantite: 25,
      quantite_recue: 0,
      prix_unitaire: 50_000,
    } as LaboCommandeLigneEntity)

    expect(dto.code).toBe('REA-012')
    expect(dto.categorie).toBe('reactif')
    expect(dto.articleNom).toBe('Réactif Glucose')
    expect(dto.uniteStock).toBe('flacon')
    expect(dto.quantite).toBe(25)
  })
})
```

#### 1b. Ajouter les tests de rôles/canaux dans `electron/handlers/__tests__/export.handler.spec.ts`

Dans l'objet `mockExportService`, ajouter exactement deux entrées après `exportBonCommandePdf: vi.fn(),` :

```ts
  previewBonCommandeLaboHtml: vi.fn(),
  exportBonCommandeLaboPdf: vi.fn(),
```

Puis ajouter ces tests juste avant le `})` final du `describe('registerExportHandlers', ...)` :

```ts
  it('enregistre les deux canaux du bon de commande laboratoire', () => {
    registerExportHandlers()
    const channels = mockHandle.mock.calls.map((c: any[]) => c[0])
    expect(channels).toContain('export:labo-commande-preview')
    expect(channels).toContain('export:labo-commande-pdf')
  })

  it('export:labo-commande-preview délègue au service avec l’id', async () => {
    registerExportHandlers()
    const handler = mockHandle.mock.calls.find((c: any[]) => c[0] === 'export:labo-commande-preview')![1]

    await handler({}, { id: 9 })

    expect(mockExportService.previewBonCommandeLaboHtml).toHaveBeenCalledWith(9)
  })

  it('export:labo-commande-pdf délègue au service avec l’id', async () => {
    registerExportHandlers()
    const handler = mockHandle.mock.calls.find((c: any[]) => c[0] === 'export:labo-commande-pdf')![1]

    await handler({}, { id: 9 })

    expect(mockExportService.exportBonCommandeLaboPdf).toHaveBeenCalledWith(9)
  })

  it('export:labo-commande-preview refuse un identifiant manquant', async () => {
    registerExportHandlers()
    const handler = mockHandle.mock.calls.find((c: any[]) => c[0] === 'export:labo-commande-preview')![1]

    const result = await handler({}, { id: 0 })

    expect(result).toMatchObject({ success: false })
    expect((result as { message?: string }).message).toMatch(/id requis/)
    expect(mockExportService.previewBonCommandeLaboHtml).not.toHaveBeenCalled()
  })

  it('export:labo-commande-pdf est protégé par les rôles commandes laboratoire', async () => {
    registerExportHandlers()
    const handler = mockHandle.mock.calls.find((c: any[]) => c[0] === 'export:labo-commande-pdf')![1]

    await handler({}, { id: 9 })

    expect(mockAuthorize).toHaveBeenCalledWith(
      'export:labo-commande-pdf',
      expect.arrayContaining(['ADMIN', 'MEDECIN', 'INFIRMIER', 'SECRETAIRE']),
    )
  })
```

Commande :

```bash
npx vitest run electron/services/__tests__/export-labo-commande.service.spec.ts electron/handlers/__tests__/export.handler.spec.ts
```

Échec attendu : `previewBonCommandeLaboHtml is not a function`, `expected [] to contain 'export:labo-commande-preview'`, `toHaveProperty("code")` (le DTO n'expose pas encore `code`).

### Étape 2 — Implémenter le service, les rôles et les canaux

#### 2a. `electron/dto/laboratoire.dto.ts`

Remplacer :

```ts
export interface LaboCommandeLigneDto {
  id?: number
  commandeId?: number
  articleId?: number
  articleNom?: string
  uniteStock?: string
  quantite?: number
  quantiteRecue?: number
  prixUnitaire?: number
  montantLigne?: number
}
```

par :

```ts
export interface LaboCommandeLigneDto {
  id?: number
  commandeId?: number
  articleId?: number
  articleNom?: string
  uniteStock?: string
  quantite?: number
  quantiteRecue?: number
  prixUnitaire?: number
  montantLigne?: number
  /** Code de l'article, joint depuis `labo_articles.code`. */
  code?: string
  /** Catégorie de l'article, jointe depuis `labo_articles.categorie`. */
  categorie?: LaboArticleCategorie
}
```

#### 2b. `electron/entities/laboratoire.entity.ts`

Dans `LaboCommandeLigneEntity`, ajouter les deux alias non décorés juste après `unite_stock?: string` :

```ts
  article_nom?: string
  unite_stock?: string
  article_code?: string | null
  article_categorie?: string
```

Puis remplacer intégralement `static toDto(e: LaboCommandeLigneEntity): LaboCommandeLigneDto` :

```ts
  static toDto(e: LaboCommandeLigneEntity): LaboCommandeLigneDto {
    return {
      id: e.id,
      commandeId: e.commande_id,
      articleId: e.article_id,
      articleNom: e.article_nom,
      uniteStock: e.unite_stock,
      quantite: e.quantite ?? 0,
      quantiteRecue: e.quantite_recue ?? 0,
      prixUnitaire: e.prix_unitaire ?? 0,
      montantLigne: Number(((e.quantite ?? 0) * (e.prix_unitaire ?? 0)).toFixed(2)),
      code: e.article_code ?? undefined,
      categorie: (e.article_categorie ?? undefined) as LaboCommandeLigneDto['categorie'],
    }
  }
```

#### 2c. `electron/services/laboratoire-stock.service.ts`

Dans `getCommande(id)` (lignes 376-383), remplacer le bloc `.select([...])` :

```ts
      .select(['labo_articles.nom as article_nom', 'labo_articles.unite_stock as unite_stock'])
```

par :

```ts
      .select([
        'labo_articles.nom as article_nom',
        'labo_articles.unite_stock as unite_stock',
        'labo_articles.code as article_code',
        'labo_articles.categorie as article_categorie',
      ])
```

Aucune migration : `code` et `categorie` sont déjà des colonnes de `labo_articles`.

#### 2d. `electron/services/export.service.ts`

Imports : remplacer la ligne d'import des templates (ligne 20) par :

```ts
import { generateUserListHtml, generateUserProfileHtml, generatePatientProfileHtml, generateCrhDiabeteHtml, generateCrcObesiteHtml, generateCrcGestaHtml, generateClinicalDocumentHtml, generateOrdonnanceHtml, generateMedicalHeader, generateFooter, generateBonCommandeHtml, generateBonCommandeLaboHtml, generateBonReceptionHtml } from '../export-templates'
```

Ajouter après `import { CommandeService } from './commande.service'` (ligne 26) :

```ts
import { LaboratoireStockService } from './laboratoire-stock.service'
```

Dans le constructeur, ajouter **en dernière position** (après `@inject(DispensationService, { isOptional: true }) private dispensationService?: DispensationService,`) :

```ts
    @inject(LaboratoireStockService, { isOptional: true }) private laboratoireStockService?: LaboratoireStockService,
```

Ajouter les deux méthodes juste après `exportBonCommandePdf` (après sa ligne de fermeture `  }`, avant le commentaire `/** Construit le HTML du bon de réception ... */`) :

```ts
  async previewBonCommandeLaboHtml(commandeId: number): Promise<string> {
    if (!this.laboratoireStockService) throw new Error('Service commandes laboratoire indisponible')
    const [commande, hospital, logo] = await Promise.all([
      this.laboratoireStockService.getCommande(commandeId),
      this.settingsService.getHospitalInfo(),
      this.logoService.getLogoBase64(),
    ])
    return generateBonCommandeLaboHtml({
      commande: {
        numero: commande.numero ?? '',
        dateCommande: commande.dateCommande ?? '',
        datePrevue: commande.dateLivraisonPrevue ?? null,
        periode: null,
        urgence: false,
        statut: commande.statut ?? null,
        fournisseurNom: commande.fournisseurNom ?? null,
        notes: commande.notes ?? null,
        lignes: (commande.lignes ?? []).map((ligne) => ({
          code: ligne.code ?? null,
          article: ligne.articleNom ?? '',
          categorie: ligne.categorie ?? null,
          unite: ligne.uniteStock ?? null,
          quantiteCommandee: ligne.quantite ?? 0,
        })),
      },
      hospital,
      logoBase64: logo,
    })
  }

  async exportBonCommandeLaboPdf(commandeId: number): Promise<string> {
    const [commande, html] = await Promise.all([
      this.laboratoireStockService
        ? this.laboratoireStockService.getCommande(commandeId)
        : Promise.reject(new Error('Service commandes laboratoire indisponible')),
      this.previewBonCommandeLaboHtml(commandeId),
    ])
    // Même réglage que la pharmacie : printToPDF ignore le CSS @page,
    // l'orientation A4 paysage doit être passée explicitement.
    const buffer = await this.generatePdf(html, { top: 0.47, bottom: 0.47, left: 0.47, right: 0.47 }, {
      landscape: true,
      pageSize: 'A4',
    })
    const numero = (commande.numero ?? `commande-labo-${commandeId}`).replace(/[^a-zA-Z0-9\-_.]/g, '_')
    return this.saveFile(buffer, `bon-commande-labo-${numero}.pdf`, [
      { name: 'PDF', extensions: ['pdf'] },
    ])
  }
```

`periode: null` et `urgence: false` sont volontaires : le DTO laboratoire n'a pas ces champs, les boîtes « Période » et « Priorité » affichent donc « — » et `NORMAL`, exactement comme le template partagé le prévoit. Ne pas inventer de champs.

#### 2e. `electron/utils/authorization.ts`

Ajouter juste après `LABO_VALIDATE_ROLES` (ligne 43) :

```ts
/** Bons de commande fournisseur du laboratoire : aperçu et export PDF. */
export const LABO_ORDER_ROLES: readonly AppRole[] = ['ADMIN', 'MEDECIN', 'INFIRMIER', 'SECRETAIRE']
```

#### 2f. `electron/handlers/export.handler.ts`

Remplacer le bloc d'import :

```ts
import {
  ACCOUNTING_ROLES,
  LABO_REQUEST_ROLES,
  PHARMACY_ORDER_ROLES,
  PHARMACY_SERVICE_ROLES,
} from '../utils/authorization'
```

par :

```ts
import {
  ACCOUNTING_ROLES,
  LABO_ORDER_ROLES,
  LABO_REQUEST_ROLES,
  PHARMACY_ORDER_ROLES,
  PHARMACY_SERVICE_ROLES,
} from '../utils/authorization'
```

Ajouter juste après le canal `export:commande-pdf` (lignes 121-124) :

```ts
  createHandler('export:labo-commande-preview', async (params: { id: number }) => {
    if (!params?.id) throw new Error('id requis')
    return await exportService.previewBonCommandeLaboHtml(params.id)
  }, { roles: LABO_ORDER_ROLES })

  createHandler('export:labo-commande-pdf', async (params: { id: number }) => {
    if (!params?.id) throw new Error('id requis')
    return await exportService.exportBonCommandeLaboPdf(params.id)
  }, { roles: LABO_ORDER_ROLES })
```

### Étape 3 — Vérifier la Tâche 2

```bash
npx vitest run electron/services/__tests__/export-labo-commande.service.spec.ts electron/handlers/__tests__/export.handler.spec.ts electron/services/__tests__/export-commande.spec.ts electron/services/__tests__/export-bon-commande-labo.spec.ts
```

Succès attendu : 4 fichiers verts ; le nouveau spec service a 4 tests, le spec handler en a 10 (5 existants/ajoutés + 5 nouveaux, total cohérent avec la suite).

---

## Tâche 3 — Bouton et aperçu dans l'UI laboratoire

**Fichiers modifiés :**
- `src/components/laboratoire/LaboratoireCommandeTab.vue`
- `src/components/laboratoire/__tests__/LaboratoireCommandeTab.spec.ts` (nouveau)

### Étape 1 — Écrire le test qui échoue

Créer `src/components/laboratoire/__tests__/LaboratoireCommandeTab.spec.ts` :

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(
  resolve(process.cwd(), 'src/components/laboratoire/LaboratoireCommandeTab.vue'),
  'utf8',
)

describe('LaboratoireCommandeTab — bon de commande imprimable', () => {
  it('propose un bouton Aperçu / PDF dans le détail de la commande', () => {
    expect(source).toContain('Aperçu / PDF')
    expect(source).toContain('@click="openLaboPreview"')
    expect(source).toContain(':disabled="detail?.id == null"')
  })

  it('branche l’aperçu et le téléchargement sur les canaux laboratoire', () => {
    expect(source).toContain('channel="export:labo-commande-preview"')
    expect(source).toContain('download-channel="export:labo-commande-pdf"')
    expect(source).toContain('orientation="landscape"')
    expect(source).toContain(':params="laboPreviewParams"')
  })

  it('transmet l’identifiant de la commande affichée', () => {
    expect(source).toMatch(/const laboPreviewParams = computed\(\(\) => \(\{ id: detail\.value\?\.id \?\? 0 \}\)\)/)
    expect(source).toContain('laboPreviewRef.value?.open()')
  })

  it('importe le composant d’aperçu partagé et l’icône Document', () => {
    expect(source).toContain("import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'")
    expect(source).toMatch(/import \{ Document, Plus, Refresh, Search \} from '@element-plus\/icons-vue'/)
  })
})
```

Commande :

```bash
npx vitest run src/components/laboratoire/__tests__/LaboratoireCommandeTab.spec.ts
```

Échec attendu : `expected source to contain 'Aperçu / PDF'` (les 4 tests échouent).

### Étape 2 — Ajouter le bouton et l'aperçu

#### 2a. Template — footer du dialog détail

Remplacer exactement :

```vue
      <template #footer>
        <el-button @click="detailDialog = false">Fermer</el-button>
        <el-button
          v-if="detail && !['annulee', 'cloturee', 'livree'].includes(detail.statut ?? '')"
          type="primary"
          @click="openReception"
        >
          Réceptionner
        </el-button>
      </template>
```

par :

```vue
      <template #footer>
        <el-button
          :icon="Document"
          :disabled="detail?.id == null"
          @click="openLaboPreview"
        >
          Aperçu / PDF
        </el-button>
        <el-button @click="detailDialog = false">Fermer</el-button>
        <el-button
          v-if="detail && !['annulee', 'cloturee', 'livree'].includes(detail.statut ?? '')"
          type="primary"
          @click="openReception"
        >
          Réceptionner
        </el-button>
      </template>
```

#### 2b. Template — composant d'aperçu

Insérer juste après la fermeture du dialog détail (`</el-dialog>` ligne 219) et juste avant `<!-- Réception -->` :

```vue
    <HtmlPreviewDialog
      ref="laboPreviewRef"
      title="Bon de commande laboratoire"
      channel="export:labo-commande-preview"
      download-channel="export:labo-commande-pdf"
      orientation="landscape"
      :params="laboPreviewParams"
    />
```

#### 2c. Script — imports

Remplacer :

```ts
import { Plus, Refresh, Search } from '@element-plus/icons-vue'
```

par :

```ts
import { Document, Plus, Refresh, Search } from '@element-plus/icons-vue'
```

Ajouter après `import { ipcInvoke } from '@/utils/ipc'` :

```ts
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'
```

#### 2d. Script — état et ouverture

Ajouter juste après `const receptions = ref<any[]>([])` (ligne 371) :

```ts
const laboPreviewRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)
const laboPreviewParams = computed(() => ({ id: detail.value?.id ?? 0 }))

function openLaboPreview(): void {
  if (detail.value?.id == null) return
  laboPreviewRef.value?.open()
}
```

`HtmlPreviewDialog` fournit déjà les boutons **Imprimer** (impression navigateur de l'iframe) et **Télécharger PDF** (`downloadPdf`), ainsi que la télécommande `open()` via `defineExpose`. Aucun autre composant à créer.

### Étape 3 — Vérifier la Tâche 3

```bash
npx vitest run src/components/laboratoire/__tests__/LaboratoireCommandeTab.spec.ts
```

Succès attendu : 1 fichier, 4 tests verts.

---

## Tâche 4 — Vérification complète

Exécuter les commandes dans cet ordre, depuis la racine `/home/oumar-zenithblox/projects/clinique-diabete-endo` :

```bash
npx vitest run
```

Résultat attendu : **214+ fichiers de tests, 3741+ tests réussis, 0 échec** (3 nouveaux fichiers de tests ajoutés par ce plan : `export-bon-commande-labo.spec.ts`, `export-labo-commande.service.spec.ts`, `LaboratoireCommandeTab.spec.ts`).

```bash
npx tsc --noEmit
```

Résultat attendu : aucune erreur TypeScript (code de sortie 0).

```bash
npx vue-tsc --noEmit
```

Résultat attendu : aucune erreur TypeScript/Vue (code de sortie 0).

```bash
npx eslint electron/export-templates.ts electron/dto/laboratoire.dto.ts electron/entities/laboratoire.entity.ts electron/services/laboratoire-stock.service.ts electron/services/export.service.ts electron/utils/authorization.ts electron/handlers/export.handler.ts electron/handlers/__tests__/export.handler.spec.ts electron/services/__tests__/export-bon-commande-labo.spec.ts electron/services/__tests__/export-labo-commande.service.spec.ts src/components/laboratoire/LaboratoireCommandeTab.vue src/components/laboratoire/__tests__/LaboratoireCommandeTab.spec.ts --quiet
```

Résultat attendu : aucune erreur (code de sortie 0).

```bash
graphify update .
```

Résultat attendu : graphe mis à jour sans erreur (les fichiers `graphify-out/` peuvent apparaître comme modifiés, c'est normal).

Ne pas exécuter `git add` ni `git commit` : le projet ne commit pas dans ce flux.

---

## Self-review

- **Spec couverte** : aperçu iframe + impression navigateur + téléchargement PDF via `HtmlPreviewDialog` réutilisé ; en-tête/métadonnées/signatures/pied de page/CSS partagés avec la pharmacie ; 6 colonnes `N° | Code | Article | Catégorie | Unité | Quantité` ; aucun prix, `GNF`, `montant` ni total financier ; total de quantité conservé ; fournisseur réel ; statut traduit ; échappement XSS ; A4 paysage ; catalogue non dupliqué ; bon de réception labo hors périmètre ; rôles `LABO_ORDER_ROLES` ; id requis sur les deux canaux ; non-régression pharmacie (7 colonnes).
- **Noms de champs réels** : `LaboCommandeDto.{numero,dateCommande,dateLivraisonPrevue,statut,fournisseurNom,notes,lignes,montantTotal}`, `LaboCommandeLigneDto.{articleNom,uniteStock,quantite,prixUnitaire,montantLigne}` + nouveaux `code`/`categorie` issus des colonnes existantes `labo_articles.code`/`labo_articles.categorie`. Aucun champ inventé (`periode`/`urgence` explicitement laissés vides).
- **Aucun placeholder** : types, signatures, extraits Vue, tests, commandes et résultats attendus sont fournis intégralement ; aucun `TBD`, « à adapter » ou code laissé à l'initiative de l'exécutant.
