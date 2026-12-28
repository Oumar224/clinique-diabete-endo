---
paths:
  - "electron/export-templates.ts"
  - "electron/services/export.service.ts"
  - "electron/handlers/export.handler.ts"
  - "electron/utils/**"
  - "src/components/common/HtmlPreviewDialog.vue"
  - "src/composables/useExport.ts"
---

# Export HTML/PDF et aperçus

- Les gabarits HTML/PDF des documents cliniques, comptables et rapports sont dans `electron/export-templates.ts` et orchestrés par `electron/services/export.service.ts` / `electron/handlers/export.handler.ts`.
- Les documents cliniques utilisent l'en-tête/pied institutionnel CDE et une mise en page A4 cohérente (en-tête, titre, contenu, signature, pagination). Ne pas inventer un style différent sans demande explicite : réutiliser les helpers et classes existants.
- Un nouvel export ou une modification de gabarit doit garder l'aperçu HTML et le téléchargement PDF synchronisés (mêmes données, mêmes libellés), avec des tests de rendu dans `electron/services/__tests__/`.
- Les tests et aperçus utilisent des données fictives ; ne jamais copier de vrai document patient dans une fixture ou un test.
- Vérifier visuellement au moins un PDF/aperçu par document modifié (données de démo) et signaler les changements de structure dans la PR.
- Éviter les chemins personnels ou noms de fichiers locaux dans les gabarits et messages d'erreur.
