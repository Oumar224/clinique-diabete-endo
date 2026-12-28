# Règles d'interface

CDE est une application desktop dense et opérationnelle : beaucoup de tableaux, de filtres et de formulaires, lus toute la journée sur un écran de clinique. Les règles ci-dessous complètent [design-system.md](design-system.md) (où sont les tokens et les composants).

## Shell

- **Sidebar** (`SideBar.vue`) : logo CDE, navigation par modules, dossier « Patients » pliable avec recherche, section « Patients ouverts » (persistée en session), indicateur de synchronisation, profil + déconnexion. Un module n'apparaît que pour les rôles autorisés.
- **Topbar** (`TopBar.vue`) : sur une route patient, bandeau d'identité (avatar/civilité, nom, âge, N° SS masqué, assurance, adresse éventuelle, tag « Allergies ») ; toujours le centre d'alertes internes. Sur les autres écrans, barre simple.
- **Zone de contenu** (`DashboardLayout.vue`) : conteneur défilant unique (`.dashboard__main`), remis en haut à chaque navigation, padding 16/24 px. Toute vue enfant ne crée pas son propre scroll de page.
- **Dossier patient** (`PatientLayout.vue`) : bannière patient, bandeau de section teinté avec titre unique (`h1`), sous-titre et actions injectés par la vue via `PATIENT_PAGE_CHROME`, et onglets de section (`PatientSectionTabs`) rendus dans le bandeau. La vue routée possède le contenu des onglets ; la barre d'onglets appartient au layout.

## En-têtes et actions

1. Un écran de gestion porte **un seul titre de page** (`.cde-page-title` 16 px) et éventuellement un sous-titre court (`.cde-page-sub`). Les actions principales sont à droite (`.cde-page-actions`).
2. Les barres de filtres et actions secondaires vivent dans `.cde-toolbar` / `.cde-filters` : labels courts en majuscules (`.cde-filter__label`), recherche à gauche, actions à droite. Ne pas empiler deux en-têtes de page.
3. Sur les écrans patients, un titre de page secondaire ne doit pas apparaître dans la vue : le titre et les actions sont téléportés dans le bandeau du layout (`PATIENT_PAGE_CHROME`).
4. Un bouton principal par zone (`type="primary"`). Les actions de ligne sont des boutons texte/icône compacts avec `aria-label` ; les actions destructrices utilisent `type="danger"` et une confirmation (`ElMessageBox.confirm`).
5. Les boutons ont des tailles compactes : 28 px par défaut, 24 px en `small`, bouton texte 24 px. Ne pas créer de gros boutons marketing.

## Onglets

- Les onglets d'un écran de gestion utilisent `el-tabs class="cde-tabs"` : bandeau teal foncé de 40 px collé sous l'en-tête, onglet actif blanc, compteurs `.cde-tabs__count`.
- Les onglets de section d'un patient sont rendus par `PatientLayout` (boutons `role="tablist"`/`role="tab"` dans le bandeau, état actif partagé via `PATIENT_ACTIVE_SECTION_TAB`).
- Un onglet doit correspondre à une section existante du formulaire ou du dossier ; ne pas inventer d'onglet sans contenu réel. Les formulaires dynamiques peuvent masquer des onglets via `hiddenTabs`.

## Tableaux et listes

1. Toujours utiliser `el-table` dans `.cde-table-card` ou `.cde-table-wrap`. Le tableau ne déborde jamais la page : le scroll horizontal est interne au conteneur, l'en-tête reste collant, `scrollbar-gutter: stable` évite les sauts.
2. **Densité** : en-têtes 10 px majuscules sur fond `--cde-header-bg`, texte `--cde-header-text` ; lignes 11–12 px ; `td` padding 0 12 px ; bordures `--cde-border-soft`.
3. **Ordre des colonnes** : identifiant/label lisible d'abord, méta secondaire sous la valeur (`.cde-cell-stack`), montants et nombres à droite (`cde-num`, `cde-amount`, chiffres tabulaires), statut en badge, actions en colonne fixée à droite (`.cde-actions`, filet vertical de séparation).
4. Les textes longs sont tronqués avec `title` (`.cde-cell-text`) ; les nombres ne sont jamais tronqués.
5. Toute liste paginée utilise `useTablePagination` / `clampPage` et un pied `.cde-footer` avec le nombre d'éléments et `el-pagination`. Réinitialiser la page quand le filtre change.
6. Une liste vide montre un état vide explicite (`.cde-empty`) dans la carte, jamais un tableau nu sans explication.
7. Les actions groupées (paiements, transferts, impressions) sont dans la barre d'outils ou le pied, pas dans une colonne surchargée.

## Badges et statuts

- Un statut est un badge `.cde-badge` avec une seule tonalité : `--success` (terminé, payé, validé, réalisé), `--warning` (en attente, à faire, brouillon), `--danger` (annulé, en retard, erreur), `--info` (en cours, planifié), `--muted` (neutre, désactivé).
- Un badge porte un point coloré (`::before`) et un libellé court. Ne pas coder la couleur d'un statut en dur dans un composant : utiliser les classes de tonalité.
- Les montants restant à recouvrer ou les dépassements peuvent utiliser `.cde-summary__value--danger` / `.cde-danger`.

## Formulaires

1. Les formulaires utilisent `el-form` avec labels au-dessus ou à gauche selon la densité de l'écran, des largeurs stables et des messages de validation Element Plus. Une erreur de champ reste à côté du champ, pas seulement dans un toast.
2. Les dialogues de formulaire portent `class="cde-dialog"` : en-tête 10–16 px, corps 14–16 px, pied aligné à droite. Un dialogue long défile dans son corps, pas dans la page.
3. Les formulaires cliniques complexes sont découpés en onglets/sections ; chaque onglet correspond à une section existante du formulaire. Les widgets réutilisent les composants existants et tolèrent les données partielles.
4. Les brouillons sont sauvegardés (`form_drafts`), et un document signé est verrouillé en lecture seule : ne pas réactiver les champs sans passer par le flux de re-signature prévu.
5. Les champs calculés (IMC, scores, protocoles insulinothérapie, calculs Gesta) restent dans les helpers de `src/utils/` / composables dédiés, pas dans le template.
6. Les dates et heures sont affichées dans un format français lisible ; les montants dans la devise de la clinique (`formatCurrency`).

## États, erreurs, retours

- Un chargement de liste ou de formulaire utilise `v-loading` ou un texte de chargement discret ; pas de spinner plein écran bloquant.
- Les erreurs métier remontent par `ipcInvoke` (toast global) ou `ElMessage` ; passer `{ silent: true }` quand l'appelant gère son propre message. Ne pas laisser une boucle de toasts : une erreur de rendu non gérée est interceptée par `DashboardLayout` (`ui-error.ts`) et corrigée à la source.
- Les succès utilisent `ElMessage.success` avec un message court et factuel.
- Les alertes persistantes (avertissements, rappels) utilisent `.cde-alert` / `.cde-alert--danger` en haut de la zone concernée.

## Accessibilité

- Chaque bouton icône a un `aria-label` explicite ; chaque champ de filtre a un `aria-label` ou un label associé.
- Les onglets patient exposent `role="tablist"` / `role="tab"` / `aria-selected` ; les tableaux gardent leurs en-têtes sémantiques.
- Le focus clavier reste visible (contour net sur les onglets, y compris sur l'onglet actif).
- Les contrastes suivent les valeurs documentées dans `cde-ui.css` (≥ 4.5:1 pour le texte). Toute nouvelle combinaison de couleurs doit être vérifiée.
- Les données sensibles affichées dans les bandeaux (N° SS/NIR) sont masquées (`maskNir`).
- Les textes destinés à l'utilisateur sont en français, sans jargon technique ni nom de machine/chemin.

## Impression et exports

- L'impression masque filtres, actions et pagination ; les tableaux s'étendent sans hauteur max.
- Les exports HTML/PDF/DOC utilisent les gabarits institutionnels (`electron/export-templates.ts`) : en-tête CDE, titre, contenu, signature, pagination. L'aperçu et le téléchargement doivent montrer exactement les mêmes données et libellés.
- Toute modification d'un export est vérifiée visuellement sur au moins un document avec des données de démo.

## Vérification visuelle (obligatoire)

Toute modification UI fournit dans la PR une **capture avant/après** ou une **courte vidéo/GIF** (20–60 s), avec des **données fictives uniquement**, sans secret ni chemin personnel. Les médias ne sont jamais commités dans le dépôt. Pour une fonctionnalité complète, joindre une vidéo du parcours de bout en bout.
