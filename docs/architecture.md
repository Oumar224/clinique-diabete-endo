# Architecture

CDE est une application **Electron** mono-poste : un processus principal TypeScript possède la base SQLite locale et toute la logique métier ; un renderer **Vue 3** affiche l'interface et ne parle au processus principal que par IPC. La synchronisation vers un serveur distant est optionnelle et repose sur **Automerge**.

## Vue d'ensemble

```
┌──────────────────────── renderer (src/) ────────────────────────┐
│ Vue 3 + TS + Vite + Element Plus, router en mémoire             │
│ views → composables (`use*`) → `ipcInvoke` → window.electronAPI │
└───────────────────────────────┬─────────────────────────────────┘
                    contextBridge (electron/preload.ts)
┌───────────────────────────────┴─────────────────────────────────┐
│ process principal (electron/)                                   │
│ handlers/ (minces) → services/ (métier, TSyringe)               │
│ entities/ + dto/ + migrations/ → Kysely → SQLite (node:sqlite)  │
│ automerge/ (sync locale + WebSocket), export-templates.ts       │
└─────────────────────────────────────────────────────────────────┘
```

- **Renderer** : `src/views/` (écrans), `src/components/` (composants partagés et par domaine), `src/composables/` (état et appels IPC), `src/utils/`, `src/types/`, `src/styles/`. Pas de store externe : les composables exposent des refs de module et les vues les consomment.
- **Processus principal** : `electron/main.ts` (démarrage, fenêtre, auto-update), `electron/handlers/` (canaux IPC), `electron/services/` (logique métier), `electron/dto/`, `electron/entities/`, `electron/migrations/`, `electron/automerge/` (synchronisation).
- **Isolation** : `contextIsolation: true`, `nodeIntegration: false`, `spellcheck: true` (langue `fr`). Le preload n'expose que `window.electronAPI` : `getVersion`, `invoke`, `autoUpdater`, `onEntityChanged`, `onSyncProgress`.

## Démarrage (electron/main.ts)

À `app.whenReady()` :

1. Suppression du menu applicatif (`Menu.setApplicationMenu(null)`).
2. `registerAllHandlers()` — enregistre tous les handlers IPC (`electron/handlers/index.ts`).
3. `AppDatabaseDatasource.initialize()` — migrations, réparation/retry, seeds, enregistrement des entités, initialisation Automerge. En cas d'échec, une boîte d'erreur est affichée et l'application s'arrête : on ne démarre jamais sur un schéma cassé.
4. `AuditLogService.startAutoPurge()` — purge automatique du journal d'activité.
5. `AppointmentEmailService.startPolling()` — relève périodique des demandes de rendez-vous par e-mail.
6. `AutomergeSyncService` puis `RemoteSyncService.start()` — sync locale et distante (si une session est configurée).
7. `setupIpcDispatcher()` — dispatch des événements de synchronisation vers le renderer.
8. `createWindow()` — fenêtre 1280×800, minimum 1200×680, `show: false` puis `ready-to-show`, charge l'URL Vite (`VITE_DEV_SERVER_URL`) ou `dist/index.html`, applique le logo personnalisé s'il existe.
9. Auto-update (`electron-updater`), configuré par `app-update.yml` (provider GitHub).

En développement (`!app.isPackaged`), l'auto-update force la config de dev et expose une fausse mise à jour (`1.0.1`) pour tester l'UI.

## IPC et services

- **Un canal = un handler mince.** Chaque fichier de `electron/handlers/` enregistre un ou plusieurs canaux `ipcMain.handle` et délègue au service résolu par le conteneur **TSyringe** (`@singleton()`, injection de `AppDatabaseDatasource`). La validation, les transitions d'état et les transactions vivent dans le service.
- **Convention de nommage** : `<domaine>:<action>` (ex. `clinical-documents:get-types`, `sync:configure-session`).
- **Réponse standard** : `{ success, data?, message? }`. Côté renderer, `ipcInvoke<T>(channel, params, { silent })` (`src/utils/ipc.ts`) sérialise les params via JSON (supprime `undefined`, débarrasse les proxies Vue), lève une erreur et affiche un toast `ElMessage` si `success` est faux ; `{ silent: true }` laisse l'appelant gérer le message.
- **Événements main → renderer** : `entity:changed` (création/mise à jour/suppression, source locale ou distante), `sync:progress` (phases de synchronisation) et les événements d'auto-update (`update_available`, `download_progress`, `update_downloaded`, `update_error`).
- **Handlers par domaine** (voir `electron/handlers/index.ts`) : `auth`, `session`, `patient`, `patient-attachment`, `patient-care`, `patient-acte`, `encounter`, `stay`, `care-unit`, `contact-origin`, `insurance`, `clinical-document`, `administrative-document`, `document-attachment`, `attachment-type`, `form-draft`, `prescription`, `conservateur`, `exam-type`, `exam-parameter`, `exam-request`, `exam-result`, `ordonnance-libre`, `specialty`, `medicament`, `stock`, `fournisseur`, `unite-stock`, `laboratoire`, `laboratoire-stock`, `dispensation`, `commande`, `invoice`, `salaire`, `depense`, `caisse`, `apport`, `indicateurs`, `dashboard`, `appointment`, `appointment-email`, `email`, `identity`, `settings`, `internal-alert`, `document-delivery`, `audit-log`, `export`, `user-attachment`, `sync`.

## Base de données

- **Fichier** : SQLite local `cde-clinique.db` dans `app.getPath('userData')` (chemin surchargeable pour les tests via le token `DB_PATH`). Accès par le dialecte Kysely `NodeSqliteDialect` au-dessus de `node:sqlite` (Node 22+).
- **Schéma** : interface `DB` et liste `ENTITIES` dans `electron/entities/database.ts` ; entités typées `electron/entities/*.entity.ts` ; DTO `electron/dto/`.
- **Migrations** : `electron/migrations/NNN-*.ts`, enregistrées dans `electron/services/migration.service.ts` (Kysely `Migrator`), numérotation jusqu'à `158`. Elles sont idempotentes, prévoient un `down` quand c'est possible et portent aussi les **seeds** (types de documents cliniques, formulaires, référentiels, schémas de documents vierges dans `electron/migrations/blank-form-schemas/`).
- **Échec de migration** : le DDL SQLite n'est pas transactionnel chez ce driver. En cas d'échec, `AppDatabaseDatasource` applique `repairCriticalSchema` (colonnes critiques manquantes) puis retente la chaîne une fois ; si le retry échoue, l'erreur remonte et l'application s'arrête. `PRAGMA foreign_keys` est désactivé pendant les migrations puis réactivé.
- **Seeds au démarrage** : `SeedService.seed()` complète les référentiels manquants après les migrations.
- **Domaines de données** :
  - identité et dossier : patients, personne de confiance, pièces jointes patient, sites, assurances, localités, antécédents/soins ;
  - parcours : contacts (`encounters`), séjours (`stays`) et mouvements, unités de soins, services, origines de contact, actes, tarifs ;
  - clinique : types de documents cliniques, documents cliniques, signatures, pièces jointes de document, brouillons de formulaire, prescriptions, ordonnances libres, conservateurs, dispositifs et voies, signes vitaux, plan de soins ;
  - examens et laboratoire : catégories/types d'examens, paramètres, demandes, résultats, pièces jointes de demande, factures de laboratoire ;
  - pharmacie : médicaments, stock, lots, pièces jointes de lot, mouvements, fournisseurs, unités de stock, commandes, dispensation, paiements de vente ;
  - finance : factures, lignes, paiements, devises, salaires, dépenses, caisse, apports, historique des prix, indicateurs annuels (dont saisies manuelles) ;
  - système : utilisateurs et relations (sites, services, unités, spécialités), sessions, réglages (`app_settings`), types de pièces jointes, email, documents administratifs et leurs types, alertes internes et lectures, journal d'audit et lignes, livraisons de documents, documents Automerge.
- **Tables locales (hors sync Automerge)** : le journal d'audit (`audit_log`, `audit_log_line`) et les documents administratifs (`administrative_document`, types) sont gérés en SQL local ; les alertes internes et l'historique de livraison de documents ne passent pas non plus par Automerge.
- **Sauvegarde / restauration** : `system.service.ts` sauvegarde et restaure le fichier SQLite (avec sauvegarde de sécurité et redémarrage requis) depuis **Paramètres › Système**.

## Synchronisation

- **Locale** : `AutomergeSyncService` écoute `entityEventBus` (`entity:changed`, hors événements `source: 'remote'`) et écrit chaque entité modifiée comme document Automerge via `AutomergeSqliteStorageAdapter`. L'enregistrement se fait par entity type : `EntityRegistry` + `ENTITY_TYPE_MAP` (convertisseurs `toDocument` / `toEntity`).
- **Distante** : `RemoteSyncService` (`@automerge/automerge-repo`) ouvre un `Repo` avec le stockage SQLite Automerge et un `WebSocketClientAdapter`. La session est configurée par le renderer au login (`sync:configure-session` avec `userId` et `role`) ; le client signe un jeton de sync (`signSyncToken`, `jose`, TTL et URL serveur par défaut dans `electron/automerge/sync-config.ts`) et se connecte à `<serveur>?token=<jeton>`. Un timer rafraîchit le jeton ; `stop()` incrémente une génération pour ignorer les callbacks obsolètes.
- **Réception** : les documents distants déclenchent `entity:changed` (`source: 'remote'`) et `sync:progress` ; le renderer écoute via `onEntityChanged` / `onSyncProgress`. L'indicateur d'état (`SyncStatusIndicator`, `useSyncStatus`) affiche l'état de connexion. Les entités locales modifiées en base directement (audit, documents administratifs) restent hors sync.
- **Hors ligne** : sans session/serveur configuré, l'application fonctionne entièrement en local ; la sync démarre à la connexion et s'arrête à la déconnexion.

## Authentification et sessions

- **Mots de passe** : hachage `bcryptjs` (`auth.service.ts`) ; `login(email, password, rememberMe)` vérifie les identifiants, l'activité du compte et le statut du contrat. Un mot de passe temporaire/forcé déclenche `mustChangePassword` et la route `/validate-password`.
- **Sessions** : table `session`, jeton `randomUUID`, expiration glissante de **30 minutes** d'inactivité ou **7 jours** avec « se souvenir de moi » (`session.service.ts`). `validate(token)` vérifie l'expiration, le compte actif et le contrat (`Actif` / `Expiré` / `Résilié`), et invalide la session sinon. `updateActivity(token)` prolonge l'expiration.
- **Renderer** (`useAuth.ts`, `src/router/index.ts`) : restauration de session au premier chargement, `refreshActivity` à chaque navigation, garde d'authentification sur `/app/**`, forçage de `validate-password`, contrôle des rôles par `meta.roles` (redirection vers `dashboard` si hors rôle).
- **Rôles** : `ADMIN`, `MEDECIN`, `SECRETAIRE`, `PHARMACIEN`, `COMPTABLE`, `INFIRMIER`. Le menu latéral (SideBar) et les routes masquent les écrans hors rôle ; la validation métier reste faite dans les services.
- **Mots de passe oubliés** : `/forgot-password` (`ForgotPasswordView`) et `auth.service.sendResetPassword` (e-mail avec mot de passe temporaire via `email.service.ts`/SMTP).

## Exports, e-mails et diffusion

- **Exports** : `export-templates.ts` contient les gabarits HTML/CSS et couleurs (`PDF_COLORS`, `buildProfessionalPdfCss()`, `buildProfessionalOrdonnanceCss()`, en-têtes/pieds institutionnels). `export.service.ts` orchestre l'aperçu HTML et l'enregistrement : PDF via `BrowserWindow` + `printToPDF`, Excel via `exceljs`, et `.doc` pour certains documents. `export.handler.ts` expose les canaux ; `useExport.ts` et `HtmlPreviewDialog.vue` couvrent le renderer. `patient-export.service.ts` produit les exports liés au dossier patient.
- **E-mails** : `email/email-config.service.ts` (SMTP, test de connexion, `nodemailer`) et `email/email.service.ts` (bienvenue, réinitialisation de mot de passe, test). `appointment-email.service.ts` relève périodiquement une boîte IMAP (`imapflow`, `mailparser`) et transforme les messages en demandes de rendez-vous à valider (config dans Paramètres › Email RDV).
- **Diffusion de documents** : `document-delivery.service.ts` envoie un document (PDF) par e-mail, WhatsApp ou SMS avec modèles de message configurés (`DocumentDeliverySettings`, `SendDocumentDialog`) et conserve l'historique.
- **Alertes internes** : `internal-alert.service.ts` gère des alertes visibles par rôle ou utilisateur, avec sévérité (`info`, `warning`, `critical`), expiration et état lu/non lu ; `AlertCenterButton` dans la TopBar.

## Journal d'audit

`audit-log.service.ts` journalise les actions (modèle, enregistrement, méthode, canal, statut, durée, acteur, appareil) dans `audit_log` et les différences de champs dans `audit_log_line`. Les valeurs sensibles sont masquées (`audit-masking`) et les listes sont paginées (50 par défaut, 500 max ; export jusqu'à 50 000 lignes). La rétention est réglable via `audit_retention_days` (défaut 7 jours, bornes 1–3650) et une purge automatique tourne au démarrage.

## Tests, CI et packaging

- **Tests** : Vitest (`vitest.config.ts`), environnement `node` par défaut, `jsdom` par fichier (`// @vitest-environment jsdom`) pour les composants Vue (`@vue/test-utils`). Un plugin Vite résout `node:sqlite` en module virtuel. Les tests vivent dans des dossiers `__tests__/` à côté du code (`electron/services/__tests__`, `electron/handlers/__tests__`, `src/**/__tests__`).
- **CI** (`.github/workflows/ci.yml`) : deux jobs sur `ubuntu-24.04`/Node 22 — `npm run typecheck` et `npm run test:unit -- --run` (`ELECTRON_SKIP_BINARY_DOWNLOAD=1`, `npm ci`).
- **Build** : Vite + `vite-plugin-electron` produisent `dist/` (renderer) et `dist-electron/` (main + preload). `electron-builder.json5` : `appId: com.cde.clinique`, `productName: CDE`, sortie `release/${version}`, cibles Windows `nsis` (installation par utilisateur, dossier modifiable), macOS `dmg`, Linux `AppImage` ; publication GitHub (`Oumar224/clinique-diabete-endo`, dépôt privé).
- **Scripts** : `npm run build` (`vue-tsc`, `vite build`, `electron-builder --win nsis --publish always`) ; `npm run build:release` exige en plus `CDE_ALLOW_PUBLISH=1` et `GH_TOKEN`. La release n'est lancée que sur demande explicite (voir `.claude/rules/release-windows.md`) ; le build Windows depuis Linux est décrit dans [windows-build-on-linux.md](windows-build-on-linux.md).
