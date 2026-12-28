---
paths:
  - "**/*.spec.ts"
  - "**/*.test.ts"
  - "src/**/__tests__/**"
  - "electron/**/__tests__/**"
  - "vitest.config.ts"
  - "tsconfig*.json"
---

# Tests et vérification

- Tests avec **Vitest** (`vitest.config.ts`, environnement node par défaut ; ajouter `// @vitest-environment jsdom` pour les composants Vue). Les tests vivent dans `__tests__/` à côté du code ou dans les dossiers de tests existants.
- Mocker uniquement les frontières nécessaires (IPC, Element Plus, modules externes) et tester le vrai comportement du composant/service.
- Avant de pousser : `npm run typecheck`, `npm run test:unit -- --run` (ou tests ciblés explicitement listés dans la PR), `npm run lint`, et `npx vite build` si le build/renderer est concerné.
- Pour un correctif de bug, écrire d'abord un test qui reproduit le problème, le voir échouer, puis corriger.
- Ne pas affaiblir ou supprimer un test existant pour faire passer un changement : adapter le test au nouveau comportement attendu et expliquer pourquoi dans la PR.
- Vérification visuelle obligatoire pour l'UI : capture avant/après ou courte vidéo/GIF (20–60 s), parcours complet en vidéo pour une feature complète, avec données de démo uniquement ; médias joints à la PR/carte, jamais commités.
