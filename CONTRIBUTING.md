# Contribuer à CDE — Clinique Diabète & Endocrinologie

Merci de contribuer à CDE. Bugs, idées et propositions de correctifs sont bienvenus.

- **Questions et aide** : ouvrir une issue ou demander à l'équipe.
- **Bugs et idées** : ouvrir une issue avec le template adapté.
- **Sécurité** : ne pas ouvrir d'issue publique. Utiliser une alerte privée GitHub (Security › Advisories) ou prévenir l'équipe directement.
- **Changements importants** : ouvrir d'abord une issue pour valider l'approche avant de passer du temps sur le code.

## Travailler avec un agent

1. **Chercher les issues et PR existantes** (ouvertes et fermées) avant de créer quoi que ce soit. Si le sujet est déjà suivi, ajouter ce qui est nouveau en commentaire au lieu de dupliquer.
2. **Ouvrir l'issue** avec le template qui correspond : `bug_report.yml` ou `feature_request.yml`.
3. **Décrire précisément** : étapes de reproduction, comportement attendu et observé, version de CDE (`package.json`), version de Windows, message d'erreur ou extrait de log utile. Retirer toute donnée patient réelle, tout e-mail, nom, téléphone, chemin personnel, token ou secret avant de publier : les issues sont visibles de tous.
4. **Réserver l'issue** : commenter brièvement qu'on la prend. Sans PR après environ 3 jours, elle redevient libre.
5. **Créer une branche dédiée** à partir de la branche principale et travailler uniquement sur ce sujet.

## Pull requests

- **Une PR = un sujet.** Ne pas mélanger une feature, un refactor et une correction sans rapport.
- **Lier l'issue** : `Closes #…` dans la description.
- **Remplir le template** `.github/pull_request_template.md` : *Ce qui change* pour l'utilisateur de la clinique et *Comment je l'ai vérifié* avec les commandes réellement exécutées.
- **Avant de pousser**, lancer :
  - `npm run typecheck`
  - `npm run test:unit -- --run` (ou citer les fichiers ciblés si la suite complète n'est pas lancée)
  - `npm run lint`
  - `npx vite build` si le renderer ou la configuration de build change
- **Changements UI** : ajouter une capture d'écran avant/après ou une courte vidéo/GIF (20–60 s) montrant le changement. Pour une feature complète, ajouter une vidéo de démonstration du parcours.
- **Médias** : utiliser uniquement des données de démonstration (jamais de données patient réelles), ne pas committer les captures/vidéos dans le dépôt ; les joindre à la PR ou à la carte de suivi. Pour une vidéo, vérifier quelques images avant de la partager.
- **Pas d'attribution IA** dans les commits ou les PR.
- **Merge queue obligatoire** : après checks verts et revue, ajouter le label `queue` (`gh pr edit <n> --add-label queue`) ou `queue:hotfix` pour un correctif prioritaire, puis attendre avec `node scripts/merge-queue/merge-queue.mjs wait <n>`. Ne pas fusionner à la main ; voir `scripts/merge-queue/README.md`.
- **Ne pas lancer de release** (`npm run build`, `npm run build:release`, tags) sans demande explicite.

## Migration de données

- Les migrations SQLite sont idempotentes, réversibles via `down` quand c'est possible et enregistrées dans `electron/services/migration.service.ts`.
- Ajouter le test de migration correspondant dans `electron/services/__tests__/`.
- Ne jamais mettre de données patient réelles dans une migration, un seed, un test ou une fixture : utiliser des données fictives.

## Règles par domaine

Lire les notes dans `.claude/rules/` avant de modifier un domaine : Electron/IPC, migrations/formulaires cliniques, UI, export PDF, tests, release Windows, données patients et secrets.
