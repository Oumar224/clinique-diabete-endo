# Formulaire Vierge — Design Spec

**Statut:** Approuvé — prêt pour la planification d'implémentation
**Date:** 2026-11-28
**Périmètre:** Application Electron + Vue 3 (clinique-diabete-endo)
**Type:** Spécification de conception (design doc), pas un plan d'implémentation

> Ce document décrit **quoi construire et pourquoi**. La décomposition en tâches, les
> checkboxes d'exécution et les commandes de test font l'objet d'un plan séparé
> (`docs/superpowers/plans/`). Aucune implémentation n'est réalisée dans ce document.

---

## 1. Contexte et problème

Le dossier source `/home/oumar-zenithblox/projects/clinic/formulaire vierge` contient
8 documents « vierges » (6 PDF texte, 2 DOCX) utilisés au quotidien par les secrétaires
et les médecins de la Clinique Diabète & Endocrinologie de Conakry :

| # | Fichier source | Catégorie cible |
|---|---|---|
| 1 | `Fiche pratique HDJ 25 Sept 2026.pdf` | fiche |
| 2 | `Lettre bilan oph & cardio 06 Sept 2026.pdf` | lettre |
| 3 | `Lettre de demande d'avis 06 Sept 2026..pdf` | lettre |
| 4 | `Ordo. groupés patients.pdf` (8 pages) | ordonnance |
| 5 | `Ordo MC Barry-27 Oct 2026-SORTIE.pdf` (5 pages) | ordonnance |
| 6 | `vf Fiche référence patient 05 Sept 2026.pdf` | fiche |
| 7 | `Protocole insulinothérapie LENTE.docx` | protocole |
| 8 | `Protocole insulinothérapie SEMI-LENTE.docx` | protocole |

Ces formulaires sont aujourd'hui remplis hors de l'application (hors ligne, copie locale,
impression), puis éventuellement numérisés. Ils partagent un en-tête institutionnel
commun (« Clinique Diabète & Endocrinologie », adresse Conakry) et un bloc signature du
Dr BAH Elhadj Zainoul, mais aucun n'est disponible dans le dossier patient numérique.

**Problème.** L'application sait déjà gérer des documents cliniques structurés
(`clinical-documents`) et rendre des formulaires pilotés par schéma
(`DynamicFormRenderer`), mais elle ne propose aucun moyen de remplir, signer, prévisualiser
et exporter ces 8 formulaires administratifs/médicaux « vierges » rattachés à un patient.

**Objectif du projet.** Intégrer ces 8 modèles dans le dossier patient : les remplir via
l'UI existante, les enregistrer en base, les verrouiller par signature, et les exporter
en PDF avec la mise en page institutionnelle.

---

## 2. Objectifs / non-objectifs

### Objectifs (G)

- **G1** — Un médecin ou une secrétaire peut créer un formulaire vierge depuis le dossier
  d'un patient, le remplir, le signer (verrouillage en lecture seule), le prévisualiser
  et télécharger le PDF, sans quitter l'application.
- **G2** — Les 8 modèles sont disponibles dès la première installation (seed), avec une
  fidélité élevée aux documents sources (champs, sections, plages glycémiques, libellés).
- **G3** — Un administrateur peut activer/désactiver un modèle et modifier son schéma JSON
  depuis les paramètres, sans rebuild ni migration de code.
- **G4** — Les plages glycémiques et les listes de médicaments restent **configurables**
  via le schéma (elles sont des `options` de champ, pas des constantes codées en dur).
- **G5** — Aucun accès direct à la base de données depuis le renderer ; tout passe par IPC,
  conformément aux conventions du projet.

### Non-objectifs (NG)

- **NG1** — Pas d'OCR, pas d'import automatique des PDF/DOCX sources (ils ne sont pas modifiés).
- **NG2** — Pas de facturation, paiement ni module comptable (le fichier
  `requirement-clinique` est un backlog sans rapport, ignoré).
- **NG3** — Pas de réutilisation du domaine `clinical-documents` (voir §3, décision ADR-001).
- **NG4** — Pas de synchronisation Automerge spécifique à ce domaine dans cette version :
  les documents sont locaux (SQLite), cohéremment avec le stockage des données patient.

---

## 3. Décision architecturale (ADR-001)

### Contexte

Le projet possède déjà un domaine `clinical-documents` avec ses propres tables, canaux IPC
et templates d'export. La question posée : réutiliser ce domaine ou créer un domaine dédié ?

### Décision

**Créer un domaine distinct `blank-forms`**, avec ses propres tables, service, handlers IPC
et générateur HTML. Le choix a été **explicitement validé par l'utilisateur** contre la
réutilisation de `clinical-documents`.

### Alternatives considérées

| Option | Description | Verdict |
|---|---|---|
| **A — Domaine dédié (retenu)** | Nouvelles tables `blank_form_templates` / `blank_form_documents`, service + handlers + générateur propres. | ✅ Retenu : isolement des schémas dynamiques, cycle de vie de signature distinct, évolution indépendante. |
| **B — Réutiliser `clinical-documents`** | Ajouter une catégorie « formulaire vierge » aux tables et au service existants. | ❌ Rejeté : la sémantique (document signé/verrouillé, schéma JSON arbitraire, repeatable groups) ne correspond pas au modèle `clinical-documents`; risque de coupling et de régressions sur un domaine stable. |
| **C — Hybride** | Réutiliser les tables mais un service séparé. | ❌ Rejeté : le pire des deux mondes (couplage de schéma + duplication de logique), sans bénéfice clair. |

### Conséquences

- **Positif** — Aucune régression possible sur `clinical-documents`; code cohesive; schémas
  libres; ajout facile de nouveaux modèles par simple seed de template.
- **Négatif** — Un peu de duplication contrôlée du « letterhead / footer / signature »
  (mutualisé dans `generateBlankFormHtml`, voir §7) et de la logique de list-by-patient.
- **Neutre** — Deux tables supplémentaires et huit canaux IPC à maintenir, documentés ici.

---

## 4. Architecture

### 4.1 Vue d'ensemble (flux)

```
[PatientLayout / SideBar / TopBar]  →  route /app/patients/:id/formulaire-vierge
        ↓
FormulaireViergeView.vue  (liste des formulaires remplis ; filtres ; actions)
        ↓ "Nouveau formulaire"
TemplatePickerDialog  →  BlankFormForm.vue  (DynamicFormRenderer, préfill identité)
        ↓ useBlankForms.ts  (ipcInvoke)
[IPC blank-forms:*]  →  blank-form.handler.ts  →  blank-form.service.ts  →  Kysely/SQLite
                                                        ↓
                                      generateBlankFormHtml() → ExportService.printToPDF()
                                                        ↓
                                      HtmlPreviewDialog (aperçu / impression / téléchargement)
```

### 4.2 Couche Renderer (src/)

Nouveaux fichiers :

| Fichier | Rôle |
|---|---|
| `src/views/patients/FormulaireViergeView.vue` | Vue liste : toolbar, filtres type/statut, tableau, actions. |
| `src/components/patients/BlankFormForm.vue` | Formulaire pleine page basé sur `DynamicFormRenderer`, préfill identité patient, lecture seule si `status === 'signed'`. |
| `src/components/patients/TemplatePickerDialog.vue` | Dialog de choix du modèle (8 templates actifs, filtrables par catégorie). |
| `src/components/settings/BlankFormTemplateManager.vue` | CRUD des templates + éditeur de schéma JSON (motif `DocumentTypeFormDialog`). |
| `src/composables/useBlankForms.ts` | DTOs + wrappers IPC + état réactif + gestion d'erreur `ElMessage`. |

Fichiers existants à modifier (points d'intégration) :

| Fichier | Modification |
|---|---|
| `src/router/index.ts` | Route `patient-formulaire-vierge` sous `/app/patients/:id`, `meta` cohérentes avec les autres sections patient. |
| `src/views/patients/PatientLayout.vue` | Entrée dans `SECTION_INFO` (titre, icône, description). |
| `src/views/patients/patientSections.ts` | Entrée optionnelle dans `PATIENT_SECTION_TABS`. |
| `src/components/layout/SideBar.vue` | Entrée dans `patientSubmenuItems` + `PATIENT_ROUTES`. |
| `src/components/layout/TopBar.vue` | Ajout à la liste des routes patient. |

Conventions à respecter : `<script setup lang="ts">`, Element Plus, classes `cde-*` avec
`var(--cde-*)`, libellés français, composables + `ipcInvoke`, `ElMessage` pour les erreurs,
`onErrorCaptured` sur les vues, aucun accès backend direct.

### 4.3 Couche Electron

Nouveaux fichiers :

| Fichier | Rôle |
|---|---|
| `electron/services/blank-form.service.ts` | Logique métier + accès Kysely (CRUD documents/templates, signature, listing). |
| `electron/handlers/blank-form.handler.ts` | Enregistrement des 8 canaux via `createHandler(canal, fn, { roles })`. |
| `electron/dto/blank-form.dto.ts` | DTOs partagés (templates, documents, payloads). |

Fichiers existants à modifier :

| Fichier | Modification |
|---|---|
| `electron/db/migrations/*` (nouvelle migration) | Création des 2 tables + seed des 8 templates. |
| `electron/handlers/index.ts` | Import + appel d'enregistrement du nouveau handler (auto-registration). |
| `electron/services/export.service.ts` | Réutilisation de `printToPDF` / `saveFile` (déjà existants) ; aucun nouveau transport. |
| `electron/export-templates.ts` | Ajout de `generateBlankFormHtml()` + partials partagés en-tête/pied/signature. |
| `electron/utils/authorization.ts` | Ajout d'un `BLANK_FORM_ROLES` (read: tous les rôles dossier ; write/sign: médecin/secrétariat habilité). |

### 4.4 Canaux IPC

| Canal | Sens | Description |
|---|---|---|
| `blank-forms:list-templates` | renderer → main | Liste des templates actifs (filtre catégorie optionnel). |
| `blank-forms:list-by-patient` | renderer → main | Formulaires remplis d'un patient (joint le libellé du template). |
| `blank-forms:create` | renderer → main | Crée un document `draft` à partir d'un `templateId` + `formData` initial. |
| `blank-forms:update-data` | renderer → main | Met à jour `form_data` (refusé si `signed`). |
| `blank-forms:sign` | renderer → main | Passage `draft → signed`, `signed_at = now`, verrouillage définitif. |
| `blank-forms:delete` | renderer → main | Suppression d'un document (confirmation côté UI). |
| `blank-forms:preview` | renderer → main | Retourne le HTML généré (consommé par `HtmlPreviewDialog`). |
| `blank-forms:export-pdf` | renderer → main | `generatePdf` + `saveFile` (Nom de fichier `CDE-<code>-<patient>-<date>.pdf`). |

Tous les canaux utilisent `createHandler` avec contrôle de rôles ; le renderer n'accède
jamais à Kysely directement.

---

## 5. Modèle de données

### 5.1 `blank_form_templates`

| Colonne | Type | Contraintes | Remarques |
|---|---|---|---|
| `id` | uuid/text PK | — | Identifiant technique. |
| `code` | text | **UNIQUE**, not null | Slug stable : `fiche-pratique-hdj`, `lettre-bilan-oph-cardio`, `lettre-demande-avis`, `ordo-groupes`, `ordo-sortie`, `fiche-reference-patient`, `protocole-insuline-lente`, `protocole-insuline-semi-lente`. |
| `label` | text | not null | Libellé français affiché. |
| `description` | text | nullable | Aide courte dans le picker. |
| `category` | text | not null | `fiche` \| `lettre` \| `ordonnance` \| `protocole`. |
| `form_schema` | text (JSON) | not null | Schéma consommé par `DynamicFormRenderer` (voir §6). |
| `active` | boolean | default `true` | Désactivation sans suppression. |
| `created_at` / `updated_at` | datetime | not null | Horodatages standard du projet. |

### 5.2 `blank_form_documents`

| Colonne | Type | Contraintes | Remarques |
|---|---|---|---|
| `id` | uuid/text PK | — | — |
| `patient_id` | uuid/text FK | not null | Référence le dossier patient. |
| `template_id` | uuid/text FK | not null | Référence `blank_form_templates.id`. |
| `form_data` | text (JSON) | not null | Valeurs saisies, `{ [fieldKey]: value }`. |
| `status` | text | not null, default `draft` | `draft` \| `signed`. |
| `signed_at` | datetime | nullable | Renseigné au passage en `signed`. |
| `created_at` / `updated_at` | datetime | not null | Horodatages standard. |

**Invariants :**
- Un document `signed` ne peut plus être modifié (`update-data` et `delete` refusés côté
  service — le verrouillage est une règle métier, pas seulement UI).
- Le `form_data` est validé contre le `form_schema` du template avant persistance (champs
  `required` du schéma).
- La suppression d'un template actif utilisé par des documents est refusée ; privilégier
  `active = false`.

### 5.3 DTOs (`electron/dto/blank-form.dto.ts`)

```ts
interface BlankFormTemplateDto {
  id: string; code: string; label: string; description?: string | null;
  category: 'fiche' | 'lettre' | 'ordonnance' | 'protocole';
  formSchema: FormSchema; active: boolean;
  createdAt: string; updatedAt: string;
}
interface BlankFormDocumentDto {
  id: string; patientId: string; templateId: string;
  templateLabel?: string; templateCode?: string;
  formData: Record<string, unknown>;
  status: 'draft' | 'signed'; signedAt?: string | null;
  createdAt: string; updatedAt: string;
}
```

Le type `FormSchema` suit la forme déjà consommée par `DynamicFormRenderer`
(sections → champs avec `key`, `label`, `type`, `required`, `options`, et options de
grille/répétition). Le schéma reste **données**, jamais codé en dur dans les composants.

---

## 6. Parcours utilisateur (UX)

### 6.1 Vue liste — `FormulaireViergeView.vue`

Miroir de `DossierClinicView` : même toolbar, mêmes styles, mêmes conventions de tableau.

- **Toolbar** : bouton « Nouveau formulaire » (primaire) ; filtres `Type` (fiche / lettre /
  ordonnance / protocole) et `Statut` (Brouillon / Signé) ; recherche textuelle sur le titre.
- **Tableau** : colonnes `Titre`, `Type`, `Date`, `Statut`, `Actions`.
- **Actions par ligne** : `Ouvrir`, `Aperçu PDF`, `Télécharger PDF`, `Signer / verrouiller`
  (masqué si déjà signé), `Supprimer` (confirmation, désactivé si signé).
- **États** : vide (« Aucun formulaire pour ce patient »), chargement, erreur (`ElMessage`).
- Badge de statut : `Brouillon` (info) / `Signé` (success), cohérent avec le reste de l'app.

### 6.2 Création et remplissage

1. Clic « Nouveau formulaire » → `TemplatePickerDialog` listant les 8 templates actifs,
   regroupés par catégorie, avec libellé + description et recherche.
2. Sélection → navigation vers la route `patient-formulaire-vierge` avec `?template=<code>`
   (ou état local), ouverture de `BlankFormForm.vue` en pleine page.
3. `BlankFormForm.vue` :
   - injecte l'identité du patient (nom, prénom, âge, date du jour) dans les champs prévus
     à cet effet (`prefill`), sans écraser les champs calculés ;
   - rend le schéma via `DynamicFormRenderer` (sections, grilles, champs répétables) ;
   - boutons `Enregistrer le brouillon`, `Aperçu PDF`, `Signer` ;
   - si `status === 'signed'`, tout le formulaire passe en `readonly` et la barre d'action
     n'affiche plus que `Aperçu PDF` / `Télécharger PDF`.
4. `Enregistrer` → `blank-forms:create` (première fois) puis `blank-forms:update-data`.
5. `Signer` → confirmation modal → `blank-forms:sign` → retour liste, badge `Signé`.

### 6.3 Gestion des modèles (paramètres)

`BlankFormTemplateManager.vue` reprend le motif `DocumentTypeFormDialog` :
liste des 8 templates (code, libellé, catégorie, actif), création d'un nouveau template,
édition du libellé/description/catégorie, et **éditeur de schéma JSON** avec validation
(parse + contrôle de structure) avant sauvegarde. Les 8 templates seedés sont modifiables
(libellés, plages glycémiques, listes) sans modifier le code.

---

## 7. Schémas des 8 modèles

Notes transverses :
- Les plages glycémiques et listes de médicaments sont des **`options` de champ** dans le
  schéma JSON (modifiables en paramètres — G4), pas des literals dans le code.
- Fidélité volontaire aux sources : on conserve le **double « Age »** dans la Fiche
  pratique HDJ et **l'absence de « Taille »** dans les constantes de la Fiche référence.
- Les plages glycémiques sont reproduites **littéralement** (ex. `0,80–1,29`, virgule décimale).
- Corrections typographiques UI autorisées : `Pétit-dejeuner` → `Petit-déjeuner`,
  `Prtocole` → `Protocole`, `Personne S/C` → `Personne à contacter`.
- « croix » des bandelettes urinaires = `select` avec options `0`, `1+`, `2+`, `3+`, `4+`.

### 7.1 Fiche pratique HDJ (`fiche-pratique-hdj`, fiche)

- **En-tête identité** : Nom, Prénom, Sexe (`M`/`F`), **Age**, Résidence, Tél, Date,
  Motif (`Diabète` / `HTA` / `Autres`), Poids, Taille, **IMC** (calculé).
- **Section A — Holter glycémique** : 4 valeurs numériques (g/l).
- **Section B — Holter tensionnel** : TA systolique, TA diastolique, FC.
- **Section C — IPS** : grille 3×3 (TA bras, TA cheville, IPS droit/gauche) + `AOMI suspect`
  (`Oui`/`Non`).
- **Section D — ECG** : `Rythme sinusal` (O/N), `Fc`, `Troubles de conduction` (O/N),
  `Troubles de répolarisation` (O/N).
- **Section E — Test d'hypotension orthostatique** : grille `Allongée`, `Assise`,
  `Debout 1 min`, `Debout 3 min` × (`TA systolic`, `TA diastolic`, `FC`) + `Présence d'HO`
  (O/N).
- **Section F — Bilan sanguin / urinaire** : liste statique (libellés figés, non saisissables).
- **Commentaires** : textarea libre.
- **Prochains RDV** : deux champs date.

### 7.2 Lettre bilan ophtalmologique & cardiologique (`lettre-bilan-oph-cardio`, lettre)

- `Mr/Mme`, `Nom`, `âge`.
- Cases à cocher `Bilan Ophtalmologique` et `Bilan Cardiologique`.
- `HbA1c` (%), `Date réalisée`.
- Corps de lettre statique (texte institutionnel) + bloc signature.

### 7.3 Lettre de demande d'avis (`lettre-demande-avis`, lettre)

- `Nom`, `âge`, `Diabétique de type` (select).
- Nature : `Consultation` / `Bilan` / `Suivi` (checkboxes).
- `Motif(s)` : textarea libre.
- Formule de clôture statique + bloc signature.

### 7.4 Ordonnance — patients groupés (`ordo-groupes`, ordonnance, 8 pages source)

- `Date`, `Nom du patient`, `âge`.
- `Type de document` : select `Ordonnance` / `Lettre d'adressage` / `Protocole insulinothérapie`.
- **Groupes de médicaments répétables** : `{ Médicament + Dosage, Posologie }`.
- **Groupes de quantités répétables** : `{ Durée + Unité }`.
- **Protocole insulinothérapie (optionnel)** : grille 4 colonnes, plages
  `<0,80` / `0,80–1,29` / `1,30–1,79` / `1,80–2,29` / `2,30–2,79` / `2,80–3,29` /
  `>3,30` × 3 cellules de dose (petit-déj / déjeuner / dîner) + cellule finale statique
  « boire beaucoup d'eau et consulter ».
- Bloc `INSULATARD` : champs matin / soir (doses de basal).

### 7.5 Ordonnance de sortie (`ordo-sortie`, ordonnance, 5 pages source)

- `Date`, `Patient`, `âge`, `Corps` (textarea libre).
- **Listes répétables** : `Médicaments`, `Examens`, `Fournitures`.
- Optionnel `Envoyer le bilan à` : email.
- Protocole de soins de plaie : **preset sélectionnable** (texte statique pré-rempli).
- Bloc signature.

### 7.6 Fiche référence patient (`fiche-reference-patient`, fiche)

- **Identité** : `Prénoms et Nom`, `Age`, `Profession`, `Adresse`, `Personne à contacter`,
  `Quartier`, `Commune`, `Tél`.
- `Reçu le` : date + heure.
- `Symptômes d'admission` : textarea ; `Évolution` : textarea.
- `Histoire de la maladie` : textarea.
- **Sous-schéma « Constantes » réutilisé deux fois** (admission avec `Taille`, référence
  **sans** `Taille`, conformément à la fidélité décidée) :
  `Glycémie` (+ `à jeun` / `en PP`), `TA`, `Fc`, `Température`, `SaO2`, `Cétonémie`,
  `Cétonurie` (0/1+/2+/3+/4+), `Glycosurie` (id.), `Protéinurie` (id.), `Leucocyturie`,
  `Poids`, `Taille` (admission uniquement), `IMC`.
- `Traitement antérieur`, `Comorbidités`, `Particularités de l'examen`,
  `Hypothèses diagnostiques`, `Résultats des examens complémentaires`,
  `Traitement reçu` : textareas.
- `Motif de référence`, `Service destinataire`, `Hôpital / Clinique`, `Médecin`.
- `Fait à Conakry le` : date + heure ; signature `Médecin du jour / de garde`.

### 7.7 & 7.8 Protocoles d'insulinothérapie (`protocole-insuline-lente`,
`protocole-insuline-semi-lente`, protocole)

**Un seul schéma** avec un **discriminateur `typeInsuline`** (`LENTE` / `SEMI-LENTE`) ; deux
templates seedés pointent dessus avec des valeurs par défaut différentes.

- `Date`, `Nom et Prénoms`, consignes statiques d'instruction.
- **Grille 4 colonnes** : `Glycémie mésurée` / `Petit-déjeuner` / `Déjeuner` / `Dîner`.
- **8 plages glycémiques** (options configurables), soit **24 cellules de dose** :
  `<0,80` ; `0,80–1,00` ; `1,10–1,49` ; `1,50–1,99` ; `2,00–2,49` ; `2,50–2,99` ;
  `3,00–3,49` ; `3,50–4,00`.
- La dernière ligne (`3,50–4,00`) porte la mention statique « Boire beaucoup d'eau et
  consulter » (les 3 cellules de dose sont non saisissables).
- **LENTE** : 1 champ supplémentaire `Insulatard du soir` (basal).
- **SEMI-LENTE** : 2 champs supplémentaires `Insulatard du matin` et `Insulatard du soir`.
- Règles d'ajustement statiques en pied de protocole.

---

## 8. Génération HTML et export

- `generateBlankFormHtml(template, formData, patient)` dans `electron/export-templates.ts` :
  - réutilise `generateMedicalHeader()` / `generateFooter()` et un **partial partagé
    en-tête/pied/signature** (en-tête « Clinique Diabète & Endocrinologie », adresse
    Conakry, bloc Dr BAH Elhadj Zainoul) ;
  - applique `escapeHtml()` sur **toutes** les valeurs saisies ;
  - dispatch selon `category` / `code` pour restituer grilles, listes répétables, cases à
    cocher et textareas ; mise en page A4 (paysage pour les grilles larges si nécessaire) ;
  - section `@media screen` comme les autres templates (aperçu fidèle à l'impression).
- `ExportService` existant fournit `printToPDF` (via `generatePdf`) et `saveFile` — aucun
  nouveau transport n'est introduit.
- `HtmlPreviewDialog.vue` est réutilisé tel quel : props `title`, `channel`,
  `downloadChannel`, `params`, `orientation` ; boutons Imprimer / Télécharger PDF intégrés.
- Le composable `useBlankForms.ts` expose `preview(documentId)` et `downloadPdf(documentId)`
  qui branchent ces canaux sur le dialog.

---

## 9. Stratégie de tests (Vitest)

| Cible | Fichier de test | Couverture clé |
|---|---|---|
| Vue liste | `src/views/patients/__tests__/FormulaireViergeView.spec.ts` | rendu toolbar/filtres/tableau, actions conditionnelles selon statut, gestion d'erreur. |
| Composable | `src/composables/__tests__/useBlankForms.spec.ts` | wrappers IPC (mocks `ipcInvoke`), états loading/error, verrouillage `signed`. |
| Formulaire | `src/components/patients/__tests__/BlankFormForm.spec.ts` | rendu du schéma via `DynamicFormRenderer`, préfill identité, `readonly` après signature. |
| Handlers IPC | `electron/handlers/__tests__/blank-form.handler.spec.ts` | chaque canal, contrôle de rôles, refus `update-data`/`delete` sur `signed`. |
| Service | `electron/services/__tests__/blank-form.service.spec.ts` | CRUD, invariant de signature, validation `required` du schéma. |
| Générateur HTML | `electron/services/__tests__/blank-form-html.spec.ts` | en-tête/pied/signature présents, `escapeHtml`, grilles 24 cellules, 8 plages, listes répétables. |
| Migration / seed | `electron/db/__tests__/blank-forms-seed.spec.ts` | 2 tables créées, 8 templates seedés avec `code` unique et `active = true`, schémas valides. |

Convention : specs colocalisées dans `__tests__/`, mocks IPC, aucun test ne touche à une
vraie base utilisateur.

---

## 10. Risques et mitigations

| Risque | Impact | Mitigation |
|---|---|---|
| Fidélité imparfaite aux PDF source (mise en page). | Moyen | Revue visuelle des 8 PDF générés contre les originaux avant livraison ; plages et libellés en `options` du schéma. |
| Schéma JSON invalide saisi en paramètres. | Élevé | Validation parse + structure dans l'éditeur, et validation côté service avant persistance. |
| Verrouillage de signature contourné via IPC direct. | Élevé | Invariant côté **service** (pas seulement UI) ; tests dédiés. |
| Régression sur `clinical-documents`. | Faible | Domaine totalement distinct (ADR-001), aucun fichier existant de ce domaine modifié. |
| Noms de canaux / rôles oubliés à l'auto-registration. | Moyen | Test d'enregistrement des handlers ; revue de `electron/handlers/index.ts`. |

---

## 11. Séquencement suggéré (incréments livrables)

1. **Infrastructure** : migration + tables + seed des 8 templates + DTOs + service + handlers.
2. **Générateur** : `generateBlankFormHtml()` + partials + tests HTML (aucune UI encore).
3. **Composable + IPC** : `useBlankForms.ts`, wrappers, tests.
4. **Liste** : `FormulaireViergeView.vue` + intégration route/layout/sidebar/topbar.
5. **Formulaire** : `BlankFormForm.vue` + `TemplatePickerDialog.vue` + préfill + signature.
6. **Paramètres** : `BlankFormTemplateManager.vue` + éditeur de schéma JSON.
7. **Revue finale** : vérification visuelle des 8 exports, tests complets, documentation.

Chaque incrément compile, passe ses tests et reste sûr à déployer (aucune donnée
destructive, nouveau domaine isolé).

---

## 12. Hors périmètre (récapitulatif)

- OCR / numérisation / extraction automatique depuis les PDF et DOCX sources.
- Modification des fichiers sources dans `/home/oumar-zenithblox/projects/clinic/formulaire vierge`.
- Facturation, paiements, caisse, ou toute fonction du backlog `requirement-clinique`.
- Synchronisation Automerge dédiée à ce domaine (version 1 locale).
- Implémentation effective : ce document est une spécification, pas un plan ni du code.
