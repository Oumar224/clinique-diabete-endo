---
paths:
  - "src/components/patients/**"
  - "src/views/patients/**"
  - "src/components/common/**"
  - "src/components/layout/**"
  - "src/styles/**"
---

# UI, formulaires cliniques et composants

- UI en **Vue 3 + TypeScript + Element Plus** ; respecter les composants, couleurs et tokens existants (variables CSS CDE) plutôt que d'introduire un style isolé.
- Documents cliniques : `ClinicalDocForm.vue` choisit le formulaire dédié ou `DynamicClinicalForm.vue` (schéma v2). Les onglets/widgets sont enregistrés dans `src/components/patients/form-widgets/registry.ts` et reçoivent le contexte `ClinicalWidgetContext`.
- Ne pas dupliquer la logique métier d'un onglet dans un adaptateur widget : l'adaptateur relaie les props/événements vers le composant existant.
- Les widgets doivent tolérer des données partielles/anciennes (initialiser les sous-objets et tableaux manquants) sans exception de rendu.
- L'historique des paramètres s'ouvre via `ParameterHistoryDialog` / `ParameterMultiHistoryDialog` (voir `CrhDiabeteForm.vue` et `DynamicClinicalForm.vue`) ; garder le même comportement dans tous les formulaires qui utilisent les onglets concernés.
- Toute erreur de rendu non gérée est interceptée par les vues parentes : ne pas laisser une boucle de toasts ; corriger la cause et éviter les messages répétés.
- Toute modification UI doit être vérifiée visuellement (capture avant/après ou vidéo courte) avec des données de démo uniquement ; les médias restent hors du dépôt.
- Ajouter/adapter les tests de composants (`@vue/test-utils`, environnement jsdom si besoin) et lancer les tests ciblés + typecheck.
