# Fonctionnalités

Cartographie fonctionnelle de CDE : un module par écran ou domaine, avec la route (`src/router/index.ts`), les rôles autorisés (`meta.roles` ; « authentifié » = tout utilisateur connecté) et les points d'entrée techniques (vue, composable, service). Le détail des données et de l'IPC est dans [architecture.md](architecture.md).

> Les rôles : `ADMIN`, `MEDECIN`, `SECRETAIRE`, `PHARMACIEN`, `COMPTABLE`, `INFIRMIER`. Le menu latéral masque les modules hors rôle et le routeur redirige vers `dashboard` ; la validation métier reste dans les services.

## Authentification, rôles et profil

| Route | Vue | Rôles | Ce que ça fait |
| --- | --- | --- | --- |
| `/` | `LoginView.vue` | public | Connexion e-mail/mot de passe, « se souvenir de moi » (session 7 jours au lieu de 30 min d'inactivité), mot de passe oublié. |
| `/forgot-password` | `ForgotPasswordView.vue` | public | Demande de réinitialisation : mot de passe temporaire envoyé par e-mail (`auth.service.sendResetPassword`, SMTP). |
| `/validate-password` | `ValidatePasswordView.vue` | authentifié | Changement de mot de passe obligatoire à la première connexion ou après réinitialisation. |
| `/app/profil` | `ProfilView.vue` | authentifié | Profil de l'utilisateur connecté : identité, coordonnées, fonction, spécialités, services, sites, unités, contrat et statut du compte. |

- Sessions et contrats : voir [architecture.md](architecture.md#authentification-et-sessions). Un compte dont le contrat est expiré ou résilié voit sa session invalidée.
- Le rôle conditionne l'accès aux routes et au menu (`useAuth`, `SideBar.vue`). `ADMIN` voit la section Administration complète.

## Tableau de bord

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app` | `DashboardHome.vue` | authentifié | Indicateurs de la période (montants encaissés jour/mois, facturé du mois hors annulées, restant à recouvrer, taux d'encaissement, patients enregistrés, rendez-vous, consultations réalisées), graphiques, top actes, rendez-vous du jour et à venir. |

Service : `dashboard.service.ts` (`getStats`). L'écran est le repli de toutes les redirections de rôle et de session.

## Planning

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/planning` | `PlanningView.vue` | authentifié | Grille hebdomadaire des rendez-vous : filtres, glisser-déposer pour déplacer un rendez-vous, bouton « Réaliser » sur les rendez-vous non terminés, statuts colorés (dont annulé), accès au dossier patient. |

- Données : `appointment.service.ts`, `appointments` ; statuts étendus par la migration `156-appointment-statuses`.
- Les demandes de rendez-vous reçues par e-mail (voir Paramètres › Email RDV) arrivent comme demandes à traiter ; le module patient expose aussi les rendez-vous du patient (`/app/patients/:id/rdv`).

## Patients et dossier

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/patients` | `PatientsListView.vue` | authentifié | Liste des patients : recherche, filtres, pagination (`useTablePagination`), création (« Nouveau patient »), ouverture de dossier, export Excel de la liste (`useExport`), brouillon de formulaire patient (`usePatientFormDraft`). |
| `/app/patients/:id` | `PatientLayout.vue` | authentifié | Cadre commun du dossier : bannière patient (identité, âge, NIR masqué, assurance, allergies), bandeau de section avec titre/actions/sous-titre injectés par la vue (`PATIENT_PAGE_CHROME`) et onglets de section. La barre latérale « Patients ouverts » (`useOpenPatients`) garde les dossiers ouverts pendant la session. |
| `…/dossier` | `DossierView.vue` | authentifié | Fiche patient : identité, contact et résidence, informations médicales (N° SS/assurance, site, assurance, consentement études, médecin référent, allergies), personne de confiance, pièces jointes. |
| `…/dossier-clinic` | `DossierClinicView.vue` | authentifié | Dossier clinique : contact actif (type, date, service, médecin), documents cliniques filtrables par source/type/période, création d'un document (« Nouveau Document »), import d'un PDF externe, aperçu HTML/PDF, signature/verrouillage, export PDF/DOC, pièces jointes, suppression. Les actions sensibles (signature, suppression) demandent le mot de passe de l'utilisateur (`askPassword`). |
| `…/prescription` | `PrescriptionView.vue` | `MEDECIN`, `ADMIN` | Prescriptions, soins et médicaments : prescription de médicaments, soins/actes, dispositifs médicaux et voies d'abord (voie, durée, consignes, renouvellement), alerte d'interaction, plan de soins et administration. |
| `…/ordonnances` | `OrdonnanceView.vue` | `MEDECIN`, `PHARMACIEN`, `ADMIN` | Ordonnances libres : création, édition, transfert à la pharmacie, envoi/diffusion du document. |
| `…/examens` | `ExamensView.vue` | `MEDECIN`, `ADMIN` | Demandes d'examens du patient : filtres période/type (imagerie, laboratoire, avis spécialisé)/statut (en attente, en cours, réalisé, annulé), prescripteur/réalisateur, planification, suivi. |
| `…/labo` | `ResultatsBioView.vue` | authentifié | Résultats biologiques du patient (demandes, paramètres, résultats). |
| `…/soins` | `SoinsView.vue` | `MEDECIN`, `INFIRMIER`, `ADMIN` | Administration des soins et médicaments : onglets **Plan Distribution**, **Vital Check** (signes vitaux) et **Diagramme de Synthèse** (onglets rendus dans le bandeau du layout). |
| `…/contact` | `ContactView.vue` | authentifié | Contacts (consultations/hospitalisations) du patient : création, suivi, clôture, service, unité, médecin. |
| `…/sejour` | `SejourView.vue` | authentifié | Séjours d'hospitalisation : admission, mouvements, chambre/lit, service. |
| `…/rdv` | `RendezVousView.vue` | authentifié | Rendez-vous du patient (liste, ajout, statut). |
| `…/factures` | `PatientFacturesView.vue` | authentifié | Factures du patient : lignes, paiements, soldes. |

Points clés :

- **Contact actif** : le dossier clinique travaille sur le contact actif du patient (`useEncounters` / `usePatientContext`) ; sans contact actif, la création de document est bloquée avec un message explicite.
- **Formulaires** : les documents cliniques s'appuient sur les schémas v2 et les formulaires dédiés (voir ci-dessous). Les brouillons sont conservés (`form_drafts`, `useClinicalFormSchema`, `useParameterHistory`) et les documents signés sont verrouillés.
- **Pièces jointes** : `patient-attachment`, `document-attachment` et types paramétrables (`attachment-type`), avec catégories ; photos patient et documents administratifs ont leurs propres entrées.

## Documents cliniques et formulaires dynamiques

- **Types de documents** : table `clinical_document_types` (code stable, libellé, `contact_types` consultation/hospitalisation, schéma de formulaire, acte déclenché, tarification). Le catalogue est seedé par migrations et personnalisable via les types de documents.
- **Deux moteurs de formulaire** : `ClinicalDocForm.vue` route vers un formulaire dédié (ex. CRH diabète, CRC diabète) ou vers `DynamicClinicalForm.vue` pour un schéma v2 (`useClinicalFormSchema`, `clinicalFormSchema.ts`). Un schéma v2 décrit `tabs`, `sections`, `fields`, `widgets`, `extends`, `hiddenTabs`, `customFields` ; la résolution gère l'héritage (`extends`), les onglets masqués et les champs personnalisés.
- **Widgets** : `src/components/patients/form-widgets/registry.ts` enregistre les widgets composites (onglets CRH/CRC, HDJ, protocole insulinothérapie, etc.). Chaque widget reçoit le `ClinicalWidgetContext` et relaie props/événements au composant existant sans dupliquer la logique métier ; il tolère les données partielles ou anciennes.
- **Cycle de vie** : brouillon sauvegardé (`form_drafts`) → signature (`signDocument`, verrouillage) → aperçu (HTML, `HtmlPreviewDialog`) → export PDF ou DOC (`export-templates.ts`, `export.service.ts`). Un document importé d'un PDF externe reste possible (`importPdf`) et un document clinique peut déclencher un acte facturable (`createDocumentWithActe`).
- **Historique des paramètres** : `ParameterHistoryDialog` / `ParameterMultiHistoryDialog` accessibles depuis les formulaires (onglets CRH/CRC, formulaire dynamique).
- **Documents vierges cliniques** : schémas et modèles seedés dans `electron/migrations/blank-form-schemas/` (ordonnances groupées, lettre bilan ophtalmo/cardio, demande d'avis, fiche de référence, HDJ, protocole insulinothérapie), disponibles en consultation et en hospitalisation via le sélecteur de type de document.
- **Gabarits d'export** : ordonnances, CRH/CRC, fiche HDJ, comptes rendus, bons, protocole insulinothérapie, demandes d'examens, étiquettes, reçus. Voir `.claude/rules/migrations-formulaires-cliniques.md` et `.claude/rules/export-pdf.md`.

## Documents administratifs — « Documents Vierges »

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/documents-vierges` | `DocumentsViergesView.vue` | `ADMIN`, `SECRETAIRE`, `MEDECIN` | Bibliothèque de documents administratifs locaux : liste filtrable par type/statut (brouillon, signé) et recherche, création (« Nouveau document ») ou « Autre » type, éditeur riche (`AdministrativeDocumentForm`), aperçu HTML, signature, suppression, envoi. |

- Types seedés (`administrative_document_types`) : demande de devis, note de service, attestation, courrier, compte rendu, bon de commande ; d'autres peuvent être ajoutés.
- Données locales (`administrative_document`, `administrative_document_types`), non synchronisées par Automerge ; l'envoi passe par la diffusion de documents (e-mail, WhatsApp, SMS).

## Laboratoire

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/laboratoire` | `LaboratoireView.vue` | `ADMIN`, `MEDECIN`, `INFIRMIER`, `SECRETAIRE` | Laboratoire : onglets **Demandes** (demandes liées aux patients et demandes externes sans dossier patient), **Facturation** (facturation des examens), **Stock** (réactifs/consommables), **Commandes** et **Fournisseurs**. |

- **Demandes d'examens** : `exam-request.service.ts`, `exam-type.service.ts`, `exam-parameter.service.ts`, `exam-result.service.ts` ; une demande porte analyses, priorité (normale/urgente), date/heure prévue, prescripteur, motif, statut, pièces jointes et réalisateur (`154-add-exam-request-realized-by`, `155-exam-request-remise-montants`).
- **Demandes externes** (`examRequests` sans patient) : formulaire dédié identité, prescripteur externe/structure, analyses, priorité, date/heure, motif ; l'écran peut aussi afficher le détail d'une demande.
- **Résultats** : saisie et validation des paramètres par examen (`Results`/`ResultatLaboDialog`), visibles côté patient dans « Résultats Bio » et « Demandes d'examens ».
- **Stock et facturation labo** : `laboratoire-stock.service.ts`, `useLaboratoireStock`, `useLaboratoireComptabilite`, `useLaboFactures` ; les fournisseurs et commandes réutilisent le domaine pharmacie/stock.

## Pharmacie et stock

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/pharmacie` | `PharmacieView.vue` | `PHARMACIEN`, `ADMIN` | Pharmacie : onglets **Catalogue** (médicaments et produits : DCI, nom commercial, dosage, forme, conditionnement, unité, prix achat/vente, seuil, actif), **Stock & lots** (lots par article, quantités, péremption, fournisseur, BL, pièces jointes de lot, alertes seuil/péremption, ajustement), **Commandes** et **Mouvements**. |

- Services : `medicament.service.ts`, `stock.service.ts`, `fournisseur.service.ts`, `unite-stock.service.ts`, `commande.service.ts`, `dispensation.service.ts`.
- **Dispensation** (`Dispensation` / `delivrance`) : délivrance de produits au patient, liée aux ordonnances et à la facturation pharmacie.
- **Mouvements de stock** : entrées, sorties, ajustements et transferts, avec pièces jointes (bons de livraison) et seuils d'alerte.
- La comptabilité pharmacie (ventes, paiements) est exploitée dans Comptabilité › Pharmacie.

## Comptabilité

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/comptabilite` | `ComptabiliteView.vue` | `COMPTABLE`, `ADMIN`, `SECRETAIRE`, `MEDECIN` | Synthèse de la période en tête d'écran, puis onglets **Factures**, **Salaires**, **Dépenses**, **Apports**, **Pharmacie** et **Laboratoire**. |

- **Factures** : `invoice.service.ts` (factures, lignes, paiements, statuts, remises, export Excel des factures) ; les factures patients sont aussi accessibles depuis le dossier patient.
- **Salaires**, **Dépenses**, **Apports** : `salaire.service.ts`, `depense.service.ts`, `apport.service.ts` ; la synthèse de tête affiche aussi le solde de caisse et les encaissements (`caisse.service.ts`, canal `caisse:synthese`).
- **Pharmacie / Laboratoire** : vues comptables dédiées (`usePharmacieComptabilite`, `useLaboratoireComptabilite`) regroupant ventes, paiements et factures.
- **Tarifs et devises** : `config-tarif.service.ts`, `currency.service.ts` avec historique des prix (`act-price-history`).
- **Reçus** : génération de reçus de paiement/accueil (gabarits PDF dédiés, marges spécifiques dans `export.service.ts`).

## Indicateurs

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/indicateurs` | `IndicateursAnnuelsView.vue` | `ADMIN`, `COMPTABLE` | Indicateurs annuels : plage d'années, cumul de la période, tableau par année et par métrique, détail mensuel, **saisie manuelle** possible d'une valeur (signalée) et effacement, export Excel. |
| `/app/indicateurs-mensuels` | `IndicateursMensuelsView.vue` | `ADMIN`, `COMPTABLE` | Détail mensuel des indicateurs pour une année : tableau mois par mois, export Excel et PDF (`exportIndicateursPdf`). |

- Calculs : `indicateurs.service.ts` (`getAnnualStats`, `getMonthlyStats`, `getExportRows`, `setManuel`, `clearManuel`) ; métriques issues des données cliniques et d'activité (suivi diabète/endocrino, soins ambulatoires, cas rencontrés, nouveaux venus, bilan labo, ECG, jours d'hospitalisation, etc.), avec surcharge manuelle stockée dans `annual_indicator`.
- Graphiques `chart.js` / `vue-chartjs`.

## Paramètres

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/parametres` | `SettingsView.vue` | authentifié (entrée menu dans Administration, réservée `ADMIN`) | Référentiels, tarifs et configuration générale en onglets : **Sites**, **Services**, **Unités de soins**, **Spécialités**, **Fonctions**, **Localités**, **Tarifs**, **Identité** (logo et informations de l'hôpital), **Types de pièces jointes**, **Email RDV** (configuration IMAP), **Diffusion de documents** (WhatsApp/SMS/e-mail), **Système** (versions Electron/Node/SQLite, taille de la base, statistiques par table, sauvegarde et restauration). |

- Services : `site`, `service`, `care-unit`, `specialty`, `fonction`, `localite`, `config-tarif`, `logo`, `attachment-type`, `appointment-email`, `document-delivery`, `system`. Les règles de confidentialité s'appliquent aux identifiants SMTP/IMAP/WhatsApp saisis ici.

## Configuration clinique

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/configuration-clinic` | `ConfigurationClinicView.vue` | `ADMIN` | Référentiels métier en onglets : **Stockages / Conservateurs** (conservateurs et champs de localisation), **Actes médicaux** (catalogue, tarifs, historique), **Mécanismes de contact**, **Assurances**, **Dispositifs médicaux & Voies d'abord**, **Examens** (types, catégories, paramètres). |

- Services : `conservateur`, `medical-act`, `contact-origin`, `insurance`, `dispositif-type` / `dispositifs`, `voie-type`, `exam-type`, `exam-category`, `exam-parameter`.
- Ces référentiels alimentent les formulaires (sélecteurs), la facturation (actes) et le laboratoire (examens).

## Utilisateurs

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/utilisateurs` | `UsersView.vue` | `ADMIN` | Liste des utilisateurs (photo + nom, fonction, e-mail, téléphone, spécialités, contrat, statut) ; création/édition, rôles, services/sites/unités/spécialités, pièces jointes utilisateur, mot de passe temporaire et e-mail de bienvenue, réinitialisation, contrat (date de fin, résiliation avec motif, réactivation), export Excel/PDF de la liste et fiches utilisateurs. |

- Services : `auth.service.ts` (CRUD, validation e-mail, reset), `user-attachment`, `session` ; statuts de contrat calculés dans `session.service.ts` (`Actif` / `Expiré` / `Résilié`).

## Journal d'activité

| Route | Vue | Rôles | Contenu |
| --- | --- | --- | --- |
| `/app/journal-activite` | `AuditLogView.vue` | `ADMIN` | Journal d'audit : filtres (période, utilisateur, action, objet, statut), liste paginée, détail avec différences de champs masquées, export, réglage de rétention. |

- Voir [architecture.md](architecture.md#journal-daudit) pour le modèle, le masquage et la purge automatique.

## Alertes internes et synchronisation

- **Alertes internes** : cloche dans la TopBar (`AlertCenterButton`) pour les alertes actives visibles par l'utilisateur (ciblage par rôle ou utilisateur, sévérités `info`/`warning`/`critical`, expiration, lu/non lu). Utilisée aussi par les services pour notifier des événements (ex. demandes de rendez-vous par e-mail).
- **Synchronisation** : indicateur d'état (`SyncStatusIndicator`, `useSyncStatus`) et événements main → renderer (`onSyncProgress`, `onEntityChanged`). Sans session configurée, l'application reste entièrement locale. Voir [architecture.md](architecture.md#synchronisation).

## Sécurité et confidentialité

- Les données patients restent sur le poste (SQLite local) ; aucune donnée réelle dans les tests, fixtures, captures ou tickets.
- NIR masqué dans l'en-tête patient (`maskNir`), valeurs sensibles masquées dans l'audit, rôles vérifiés côté routeur et côté service, sessions expirables.
- Aucun secret dans le dépôt (`.env` ignoré, `GH_TOKEN` uniquement pour les releases) ; voir `.claude/rules/donnees-patients-secrets.md`.
