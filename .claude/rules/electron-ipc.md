---
paths:
  - "electron/main.ts"
  - "electron/preload.*"
  - "electron/handlers/**"
  - "electron/services/**"
  - "electron/dto/**"
  - "electron/entities/**"
  - "electron/utils/**"
  - "src/utils/ipc.ts"
  - "src/composables/**"
---

# Electron, IPC et services

- Le renderer (Vue) ne touche jamais directement la base ni les modules Node : tout passe par `window.electronAPI` / `ipcInvoke` vers un handler IPC (`electron/handlers/`).
- Un canal IPC a un handler mince qui résout le service TSyringe et lui délègue la logique métier ; la validation et les transactions vivent dans le service.
- Réponse standard d'un handler : `{ success: boolean, data?: T, message?: string }`. Côté renderer, `ipcInvoke` lève une erreur et affiche un toast si `success` est faux ; passer `{ silent: true }` si l'appelant gère lui-même le message.
- Toute évolution de contrat touche ensemble : DTO (`electron/dto/`), entité (`electron/entities/`), service, handler et types/composables côté `src/`.
- Ne jamais exposer de secret, token, mot de passe ou donnée patient dans un log, un message d'erreur IPC ou une réponse envoyée au renderer.
- Valider les entrées et les transitions d'état côté service (pas seulement dans l'UI). Préserver les règles métier existantes (ex. : transitions de statut, verrouillage des documents signés, contacts/rencontres).
- Après modification : ajouter/adapter les tests du service ou du handler concerné et lancer le typecheck.
