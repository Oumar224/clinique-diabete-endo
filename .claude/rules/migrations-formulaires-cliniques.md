---
paths:
  - "electron/migrations/**"
  - "electron/services/migration.service.ts"
  - "electron/services/clinical-document.service.ts"
  - "electron/services/exam-request.service.ts"
  - "electron/services/laboratoire.service.ts"
  - "electron/services/appointment.service.ts"
  - "electron/services/encounter.service.ts"
  - "src/components/patients/**"
  - "src/types/crh-diabete.ts"
  - "src/types/crc-diabete.ts"
---

# Migrations et formulaires cliniques

- Toute évolution du schéma SQLite passe par une **migration** dans `electron/migrations/`, nommée avec le numéro suivant disponible et enregistrée dans le tableau des migrations de `electron/services/migration.service.ts`.
- Une migration est **idempotente** (rejouable sans erreur) et prévoit un `down` réversible quand c'est possible ; elle gère les données existantes sans perte silencieuse.
- Ajouter un test dans `electron/services/__tests__/` (ex. `migration-14x.spec.ts`) qui vérifie `up`, l'idempotence et le retour `down` si applicable.
- Les types de documents cliniques vivent dans `clinical_document_types` : conserver un `code` technique stable (ne pas le casser pour un simple renommage de libellé ; prévoir un alias si nécessaire), un libellé clair et `contact_types` cohérent (consultation/hospitalisation).
- Les schémas de formulaires v2 (`version: 2`, `tabs`, `sections`, `fields`, `widgets`, `extends`, `hiddenTabs`) sont résolus par le moteur dynamique ; les schémas des documents vierges sont dans `electron/migrations/blank-form-schemas/` et leur registre dans `index.ts`.
- Ne jamais mettre de données patient réelles dans une migration, un seed, un test ou une fixture : créer des données fictives. Les PDF/DOCX de modèles locaux ne sont pas commités.
- Les formulaires CRH/CRC utilisent des données imbriquées normalisées (admission, modeVieAtcd, ficheDiabete, bilanInitial, etc.) : préserver les valeurs par défaut et la rétrocompatibilité des brouillons existants.
- Après modification : lancer les tests de migration ciblés, les tests des formulaires/composants concernés et `vue-tsc --noEmit`.
