# Documentation CDE — Clinique Diabète & Endocrinologie

CDE est l'application desktop **Electron** de gestion de la Clinique Diabète & Endocrinologie : dossier patient, formulaires cliniques, demandes d'examens et résultats de laboratoire, pharmacie et stock, facturation, comptabilité, indicateurs et administration de la clinique. Les données vivent dans une base **SQLite locale** sur le poste, avec une synchronisation optionnelle par **Automerge** vers un serveur.

## Lancer et vérifier

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lance le serveur de développement Vite du renderer. |
| `npm run typecheck` | Vérifie les types TypeScript/Vue (`vue-tsc --noEmit`). |
| `npm run test:unit -- --run` | Lance la suite Vitest une seule fois. |
| `npm run lint` | Lance ESLint sur `src/` et `electron/`. |
| `npx vite build` | Vérifie le build du renderer sans packaging ni publication. |
| `npm run build:release` | Packaging Windows NSIS **et publication GitHub** (sur demande explicite uniquement, voir [release-windows.md](../.claude/rules/release-windows.md)). |

Le build Windows sur Linux (Wine) est décrit dans [windows-build-on-linux.md](windows-build-on-linux.md). Les règles de contribution et le flow issue → PR sont dans [CONTRIBUTING.md](../CONTRIBUTING.md) et [CLAUDE.md](../CLAUDE.md).

## Concepts

- **Patient** — identité, coordonnées, assurance, personne de confiance, pièces jointes et antécédents. Ouvert depuis la liste des patients, il reste accessible dans la barre latérale (« Patients ouverts ») pendant la session.
- **Contact** *(encounter)* — consultation ou hospitalisation rattachée à un patient, un service, une unité de soins et un médecin. Le contact actif porte le dossier clinique et ses documents. Un **séjour** *(stay)* décrit l'hospitalisation (admission, chambre/lit, mouvements).
- **Document clinique** — document rattaché au patient et à un contact, d'un type catalogué dans `clinical_document_types` : compte rendu d'hospitalisation (CRH), compte rendu de consultation (CRC), fiche pratique HDJ, protocole d'insulinothérapie, ordonnance, lettre, etc. Il est rempli via un formulaire dédié ou un **schéma v2** (`form_schema`), brouillon puis **signé** (verrouillé), prévisualisable et exportable en PDF (voire en DOC).
- **Schéma de formulaire v2** — définition JSON d'un formulaire : `tabs`, `sections`, `fields`, `widgets`, `extends`, `hiddenTabs`, `customFields`. Résolu par le moteur dynamique (`DynamicClinicalForm` / `DynamicFormRenderer`) ; les widgets composites réutilisent les onglets CRH/CRC existants.
- **Documents vierges (modèles cliniques)** — schémas et modèles seedés (ordonnances groupées, lettre bilan ophtalmo/cardio, demande d'avis, fiche de référence, HDJ, protocole insulinothérapie) disponibles à la création d'un document clinique en consultation comme en hospitalisation.
- **Documents administratifs** — courriers et documents internes (demande de devis, note de service, attestation, courrier, compte rendu, bon de commande, ou autre), gérés dans l'écran « Documents Vierges » (`/app/documents-vierges`) : brouillon, signature, aperçu et diffusion.
- **Rôles** — `ADMIN`, `MEDECIN`, `SECRETAIRE`, `PHARMACIEN`, `COMPTABLE`, `INFIRMIER`. Les routes et le menu masquent les écrans hors rôle ; la validation métier reste faite côté service.
- **Synchronisation** — chaque entité modifiée est enregistrée localement en document Automerge ; si une session est configurée, le client se connecte en WebSocket au serveur de synchronisation et applique les documents distants. Les tables locales non synchronisées (journal d'audit, documents administratifs, paramètres système…) restent sur le poste.

## Modules

La cartographie complète (routes, rôles, views, services) est dans [features.md](features.md). En résumé :

| Module | Écran principal | Rôles |
| --- | --- | --- |
| Tableau de bord | Accueil (`/app`) | tous |
| Planning | `planning` | tous |
| Patients et dossier | `patients`, `patients/:id/*` | tous (sections selon rôle) |
| Pharmacie et stock | `pharmacie` | `PHARMACIEN`, `ADMIN` |
| Laboratoire | `laboratoire` | `ADMIN`, `MEDECIN`, `INFIRMIER`, `SECRETAIRE` |
| Comptabilité | `comptabilite` | `COMPTABLE`, `ADMIN`, `SECRETAIRE`, `MEDECIN` |
| Indicateurs | `indicateurs`, `indicateurs-mensuels` | `ADMIN`, `COMPTABLE` |
| Documents Vierges | `documents-vierges` | `ADMIN`, `SECRETAIRE`, `MEDECIN` |
| Administration | `parametres`, `configuration-clinic`, `utilisateurs`, `journal-activite` | selon écran |

## Pour les contributeurs

- [design-system.md](design-system.md) — tokens, feuilles de style, composants et conventions pour construire une UI cohérente.
- [ui.md](ui.md) — règles d'interface : shell, en-têtes, onglets, tableaux, badges, dialogues, accessibilité, impression.
- [architecture.md](architecture.md) — architecture technique : processus Electron, IPC, SQLite/Kysely, migrations, synchronisation, auth, exports, packaging.
- [features.md](features.md) — inventaire fonctionnel par module, avec routes, rôles, vues et services.
- [CLAUDE.md](../CLAUDE.md) et [.claude/rules/](../.claude/rules/) — conventions pour les agents de code, une note par domaine.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — contribution, tests et confidentialité.
- [docs/superpowers/](superpowers/) — specs et plans de travail des évolutions passées (formulaire vierge, bon de commande laboratoire, historique des comptes rendus…).
