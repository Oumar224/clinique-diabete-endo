# CLAUDE.md

Ce fichier explique comment le dépôt **CDE — Clinique Diabète & Endocrinologie** est construit et les règles à respecter. Les règles détaillées par domaine sont dans `.claude/rules/` : une note par sujet, chargée quand un agent touche ses fichiers.

## Vue d'ensemble

- Application desktop **Electron** (Windows) de gestion de la clinique Diabète & Endocrinologie.
- Renderer : **Vue 3 + TypeScript + Vite + Element Plus**.
- Processus principal : **Electron/TypeScript**, avec handlers IPC, services, DTO et entités ; base **SQLite locale** pilotée par des migrations Kysely (`node:sqlite`).
- Tests : **Vitest + @vue/test-utils** ; vérification de types avec `vue-tsc`.
- Version de l'application : champ `version` de `package.json`.

## Commandes utiles

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lance le serveur de développement Vite du renderer. |
| `npm run typecheck` | Vérifie les types TypeScript/Vue (`vue-tsc --noEmit`). |
| `npm run test:unit -- --run` | Lance la suite Vitest une seule fois. |
| `./node_modules/.bin/vitest run --config vitest.config.ts <fichier>` | Lance un ou plusieurs fichiers de tests ciblés. |
| `npm run lint` | Lance ESLint sur `src/` et `electron/`. |
| `npx vite build` | Vérifie le build du renderer sans packaging ni publication. |
| `npm run build` / `npm run build:release` | Packaging Windows NSIS **et publication GitHub** (`--publish always`). `build:release` exige `CDE_ALLOW_PUBLISH=1` et `GH_TOKEN`. À ne lancer que sur demande explicite de release. |

## Structure du dépôt

- `electron/` : processus principal. `handlers/` (canaux IPC), `services/` (métier), `dto/`, `entities/`, `migrations/` (Schéma SQLite et seeds), `utils/`, `automerge/` (sync).
- `src/` : renderer Vue. `views/`, `components/` (dont `patients/`, `laboratoire/`, `comptabilite/`, `settings/`), `composables/`, `utils/`, `types/`, `styles/`.
- `.claude/rules/` : règles par domaine (Electron/IPC, migrations et formulaires, UI, PDF, tests, release, données patients/secrets).
- `docs/` : documentation de référence et notes de travail.
  - [docs/README.md](docs/README.md) : index (commandes, concepts, modules, contributeurs).
  - [docs/design-system.md](docs/design-system.md) : tokens, feuilles de style, composants, conventions UI.
  - [docs/ui.md](docs/ui.md) : règles d'interface (shell, en-têtes, onglets, tableaux, badges, formulaires, accessibilité, impression).
  - [docs/architecture.md](docs/architecture.md) : processus Electron, IPC, SQLite/Kysely, migrations, synchronisation, auth, exports, packaging.
  - [docs/features.md](docs/features.md) : cartographie fonctionnelle par module (routes, rôles, vues, services).
  - `docs/superpowers/` : specs et plans de travail ; [docs/windows-build-on-linux.md](docs/windows-build-on-linux.md) : build Windows sur Linux.
- `scripts/` : scripts locaux (build/outillage).

## Règles du dépôt

### Flow issue → PR (obligatoire pour chaque feature ou correction)

1. **Chercher avant de créer** : vérifier les issues ouvertes/fermées et les PR existantes. Si le sujet existe déjà, compléter en commentaire au lieu de dupliquer.
2. **Ouvrir ou lier une issue** avec le bon template (`.github/ISSUE_TEMPLATE/`) dès qu'un sujet n'existe pas. Pour les grosses évolutions, valider l'approche dans l'issue avant de coder.
3. **Réserver l'issue** : laisser un court commentaire indiquant qu'on la prend (elle est libre après ~3 jours sans PR).
4. **Travailler sur une branche dédiée** : une branche par sujet, nom explicite ; ne pas mélanger plusieurs sujets.
5. **Ouvrir une PR par sujet**, liée à l'issue (`Closes #…`), avec le template `.github/pull_request_template.md` : *Ce qui change* (pour l'utilisateur) et *Comment je l'ai vérifié* (commandes réellement exécutées).
6. **Vérifier avant de pousser** : `npm run typecheck`, `npm run test:unit -- --run` (ou tests ciblés + raison), `npm run lint`. Pour toute UI : capture avant/après ou courte vidéo de démo jointe à la PR/carte.
7. **Confidentialité** : aucune donnée patient réelle, aucun secret/token/chemin privé dans le code, les commits, branches, issues, PR, captures ou vidéos. Utiliser des données fictives de démo.
8. **Une PR = un sujet**, sans attribution IA dans les commits ou la PR ; fusionner en squash lorsque c'est possible, après checks verts et revue.

### Sécurité et données patients

- Les données patients ne quittent jamais le poste de la clinique vers le dépôt, un ticket, une capture ou une vidéo. Les exemples, tests et démos utilisent uniquement des données fictives.
- Les fichiers de référence locaux (modèles Word/PDF contenant de vrais patients) ne doivent jamais être committés ni copiés dans les fixtures.
- `.env` est ignoré par git : ne jamais committer de token, mot de passe, clé ou secret ; les secrets vivent dans l'environnement ou le gestionnaire de secrets.
- Pas de noms de machines, IP privées, chemins personnels ou identifiants internes dans le dépôt, les branches, les commits ou les PR ; utiliser des placeholders.

### Tests, UI et release

- Toute correction de bug commence par un test qui reproduit le bug quand c'est possible ; adapter ou ajouter les tests du domaine touché.
- Les migrations sont idempotentes, réversibles via `down` quand c'est possible, enregistrées dans `migration.service.ts` et testées.
- Toute modification UI fournit une preuve visuelle (capture avant/après ou vidéo/GIF court ; vidéo de démonstration pour une feature complète), avec des données de démo uniquement et sans committer les médias dans le dépôt.
- Une release Windows ne se lance que sur demande explicite ; ne pas publier de version ni de tag par initiative personnelle.

## Règles par domaine

Lire la note correspondante avant de modifier les fichiers concernés :

- `.claude/rules/electron-ipc.md` : processus principal, IPC, services, DTO/entités.
- `.claude/rules/migrations-formulaires-cliniques.md` : migrations SQLite et schémas de documents cliniques.
- `.claude/rules/ui-formulaires-cliniques.md` : UI Vue, formulaires cliniques, widgets, historique.
- `.claude/rules/export-pdf.md` : aperçu et génération PDF/HTML.
- `.claude/rules/tests-verification.md` : tests, typecheck, lint et vérification visuelle.
- `.claude/rules/release-windows.md` : version, packaging Windows NSIS et publication.
- `.claude/rules/donnees-patients-secrets.md` : confidentialité, secrets et données de démonstration.
