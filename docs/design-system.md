# Design system

CDE utilise une seule couche de design pour tout le renderer Vue : une palette clinique teal désaturée, des composants **Element Plus** thémés par variables CSS, et des classes utilitaires `.cde-*` pour les écrans de gestion. Les règles de ce que doit montrer un écran sont dans [ui.md](ui.md) ; cette page dit où sont les choses et comment en ajouter sans casser l'ensemble.

## Où sont les choses

| Élément | Emplacement |
| --- | --- |
| Tokens des écrans de gestion (`--cde-*`) : surfaces, bordures, accent, sémantique, alias | `src/styles/cde-ui.css` (déclarés sur `:root` **et** `.cde`) |
| Tokens du shell et thème Element Plus (`--cd-*`, `--el-*`) | `src/style.css` |
| Styles globaux des composants `.cde-*` (en-tête de page, barre d'outils, tableaux, onglets, badges, dialogues, résumé, panneaux, impression) | `src/styles/cde-ui.css` |
| Surcharges globales Element Plus (boutons, inputs, tags, alertes, pagination, arbre, etc.) | `src/style.css` |
| Police | `Inter`, fallback `system-ui, -apple-system, 'Segoe UI', Roboto, Tahoma, Arial, sans-serif` |
| Icônes | `@element-plus/icons-vue` (imports explicites) et `@iconify/vue` + collections `ep`, `bi`, `carbon`, `mdi` |
| Composants UI | Element Plus (auto-importé par `unplugin-vue-components` / `AutoImport`, styles importés une fois dans `style.css`) |
| Composants partagés de l'app | `src/components/common/` (`SectionHeader`, `CollapsibleSection`, `StagedCollapsibleSection`, `HospitalHeader`, `HtmlPreviewDialog`, `FormPreview`, `RecuServiceDialog`, `ResultatLaboDialog`, etc.) |
| Composants par domaine | `src/components/patients/`, `pharmacie/`, `comptabilite/`, `laboratoire/`, `settings/`, `audit/`, `prescriptions/`, etc. |
| Shell de l'application | `src/views/DashboardLayout.vue` + `src/components/layout/` (`SideBar`, `TopBar`, `SyncStatusIndicator`) |
| En-tête patient et onglets de section | `src/views/patients/PatientLayout.vue`, `src/views/patients/patientSections.ts` |
| Widgets de formulaires cliniques | `src/components/patients/form-widgets/` (`registry.ts`, `context.ts`, `*Widget.vue`) |
| Gabarits d'export HTML/PDF/DOC | `electron/export-templates.ts` (`PDF_COLORS`, `buildProfessionalPdfCss()`, `buildProfessionalOrdonnanceCss()`, …) |

## Tokens

Tous les écrans de gestion doivent porter la classe `.cde` sur leur racine et consommer les variables `--cde-*` de `cde-ui.css` :

- **Surfaces** : `--cde-surface` (#FFFFFF), `--cde-surface-tint` (#F4F9F9), `--cde-row-alt`, `--cde-header-bg` (#EAF3F3), `--cde-header-text` (#0B4F4E).
- **Lignes** : `--cde-border` (#D6E2E2), `--cde-border-soft` (#E7EEEE).
- **Accent clinique** : `--cde-accent` (#0E7C7B), `--cde-accent-strong` (#0A5F5E), `--cde-accent-tint` (#E6F1F1).
- **Sémantique** (texte + fond teinté) : `--cde-success` / `--cde-success-tint`, `--cde-warning` / `--cde-warning-tint`, `--cde-danger` / `--cde-danger-tint`, `--cde-info` / `--cde-info-tint`, `--cde-muted` / `--cde-muted-tint`, `--cde-text`.
- **Alias** : `--cde-bg`, `--cde-hover`, `--cde-table-max`.

Les valeurs sémantiques `success` (#2A7354) et `warning` (#9C5A00) sont volontairement plus foncées que la palette brute pour garantir un contraste ≥ 4.5:1 sur leur teinte. Les ratios des onglets sont documentés dans `cde-ui.css` (contrôle WCAG 2.1). Ne pas introduire de nouvelle couleur en dur dans un composant : ajouter un token dans `cde-ui.css` (ou réutiliser l'existant) et l'utiliser via `var(--cde-…)`.

Le shell (sidebar, topbar, fond de page, radius/ombres) utilise encore les tokens historiques `--cd-*` de `style.css` (ex. `--cd-primary`, `--cd-page-bg`, `--cd-radius-sm`, `--cd-space-4`, `--cd-shadow-sm`). Le thème Element Plus est mappé sur ces valeurs (`--el-color-primary`, `--el-border-color`, `--el-font-size-base` 13 px, etc.).

Côté PDF, les couleurs et styles sont centralisés dans `PDF_COLORS` et les helpers `buildProfessionalPdfCss()` / `buildProfessionalOrdonnanceCss()` de `electron/export-templates.ts`. Les gabarits réutilisent les helpers d'en-tête institutionnel, de titre, de signature et de pagination ; ils ne réinventent pas de mise en page.

## Composants et classes partagées

| Besoin | À utiliser |
| --- | --- |
| Racine d'écran de gestion | `.cde` + `.cde-page-head` (`.cde-page-title`, `.cde-page-sub`, `.cde-page-actions`) |
| Barre d'actions secondaire (sous-titre, filtres, actions) | `.cde-page-toolbar` |
| Filtres + actions | `.cde-toolbar`, `.cde-filters`, `.cde-filter`, `.cde-filter__label`, `.cde-toolbar__search`, `.cde-toolbar__select`, `.cde-toolbar__date`, `.cde-toolbar__range`, `.cde-toolbar__actions`, `.cde-toolbar__meta` |
| Barre de synthèse (KPI) | `.cde-summary` + `.cde-summary__item`, `__label`, `__value`, `__value--danger`, `__sub`, `__break` |
| Onglets | `el-tabs` avec `class="cde-tabs"` ; libellés dans `.tab-label` ; compteurs `.cde-tabs__count` |
| Tableaux | `el-table` dans `.cde-table-card` ou `.cde-table-wrap` (scrollport interne), ou `.cde-panel` / `.cde-panel__body` pour les panneaux d'analyse |
| Cellules | `.cde-num`, `.cde-amount`, `.cde-cell-stack`, `.cde-cell-text`, `.cde-muted`, `.cde-actions`, `.cde-nowrap` |
| Badges / statuts | `.cde-badge` + `--success`, `--warning`, `--danger`, `--info`, `--muted` |
| Sections | `.cde-section`, `.cde-section-head`, `.cde-section-title`, `.cde-section-meta` ; titres de panneau `.cde-panel__head`, `.cde-panel__title`, `.cde-panel__meta` |
| Pied de tableau / pagination | `.cde-footer` (`el-pagination` aligné à droite) |
| États vides | `.cde-empty` |
| Alertes | `.cde-alert` (avertissement par défaut), `.cde-alert--danger` |
| Dialogues | `el-dialog` avec `class="cde-dialog"` |
| Paires clé/valeur | `.cde-kv`, `.cde-kv__label`, `.cde-kv__value`, `.cde-summary-lines` |

Les composants partagés de `src/components/common/` encapsulent les motifs répétés (en-tête hôpital, aperçu HTML, sections repliables). Préférer un composant existant à une réimplémentation locale.

## Construire une nouvelle UI

1. **Partir d'un écran existant** de la même famille (liste de gestion, formulaire patient, onglet de paramètres, vue de comptabilité) et réutiliser sa structure `.cde-*`.
2. **Tokens uniquement** : pas de couleur hex/rgb en dur, pas de taille de police arbitraire dans les composants de gestion ; utiliser `var(--cde-…)`, `var(--cd-…)` ou les tailles existantes (titre de page 16 px, corps 13 px, méta 11–12 px, labels 10 px majuscules).
3. **Element Plus d'abord** : `el-button`, `el-input`, `el-select`, `el-date-picker`, `el-table`, `el-dialog`, `el-tabs`, `el-segmented`, `el-tooltip`, `el-alert`… Les composants sont auto-importés ; ne pas importer Element Plus à la main dans les vues.
4. **Nouveau composant partagé** : le placer dans `src/components/common/` (ou le domaine concerné), exposer des props typées, garder le style scoped léger et s'appuyer sur les classes globales.
5. **Formulaire clinique** : ajouter un schéma v2 dans `electron/migrations/blank-form-schemas/` (ou un schéma seedé) avec migration idempotente ; un onglet/widget réutilise un composant existant via `src/components/patients/form-widgets/registry.ts` et `ClinicalWidgetContext`, sans dupliquer la logique métier.
6. **Widget** : les adaptateurs sont minces (props/événements relayés au composant CRH/CRC existant) et tolèrent les données partielles ou anciennes (initialiser sous-objets et tableaux manquants).
7. **Export** : ajouter le gabarit dans `export-templates.ts`, l'orchestration dans `export.service.ts` et le canal dans `export.handler.ts` ; garder aperçu HTML et PDF synchronisés (mêmes données, mêmes libellés) et tester le rendu.
8. **Vérifier** : `npm run typecheck`, tests ciblés puis `npm run test:unit -- --run`, `npm run lint`. Toute modification visuelle fournit une capture avant/après ou une courte vidéo avec des données fictives (jamais commitées).

## Contrats à ne pas casser

- **Onglets collants** : `.cde-tabs .el-tabs__header` est un bandeau opaque `--cde-accent-strong` de 40 px, épinglé sous le haut du scrollport (`top: calc(-1 * var(--cd-space-4))`) ; l'onglet actif est un aplat blanc à texte teal foncé, les inactifs restent lisibles sur le bandeau. Ne pas redéfinir localement les couleurs d'onglets.
- **Tableaux** : `min-width: 0` + `max-width: 100%` sur les conteneurs, scroll interne (jamais de scroll horizontal de page), `scrollbar-gutter: stable`, en-têtes collants et colonne d'actions lisible. Les tableaux sans `.cde-table-wrap` défilent horizontalement d'eux-mêmes ; les colonnes numériques (`cde-num` / `cde-amount`) ne sont jamais tronquées.
- **Responsive** : les grilles de panneaux passent à une colonne sous 1100 px, la synthèse se replie sous 900 px puis 720 px. Les écrans sont pensés pour une fenêtre desktop ≥ 1200 px mais ne doivent pas déborder.
- **Impression** : les actions, filtres et pagination sont masqués, les zones de tableau ne défilent plus. Ne pas ajouter de style d'impression local contradictoire.

## Vérifications

Il n'y a pas encore de lint/audit design automatique dans CDE (contrairement à Taskdesk). Les garde-fous actuels :

- les tests de composants Vue (`@vue/test-utils`, environnement `jsdom` par fichier) et les tests de services ;
- `npm run typecheck` et `npm run lint` ;
- la vérification visuelle obligatoire dans la PR (capture avant/après ou vidéo, données de démo uniquement, médias non commités) ;
- la revue de code sur les classes `.cde-*` et les tokens.
