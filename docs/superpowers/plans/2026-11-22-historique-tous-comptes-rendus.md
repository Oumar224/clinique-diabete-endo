# Historique des paramètres — généralisation du pattern CRH à tous les comptes rendus

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Appliquer à TOUS les comptes rendus (CRH, CRC Diabète, CRC Obésité, CRC Diabète gestationnel) le même dispositif d'historique que celui déjà livré pour obésité/grossesse : (1) retirer de la section Identité les champs déjà affichés dans l'en-tête de la vue, (2) aligner tous les encarts `FormPreview` sur le pattern CRH (ligne « Modifié le … » / « Non modifié » + crayon pilotés par `meta.champs` via `fieldMeta`), (3) aligner la gestion de l'historique (watch profond sur `formData`, garde-fou de synchronisation, dialogues simple + multi, registre `PARAMETER_META`), (4) enregistrer la sélection sémantique des 23 paths à historiser.

**Architecture:** Une seule source de vérité `src/utils/parameter-history.ts` (labels, formateurs, extracteurs, groupes) ; chaque formulaire possède son propre `takeDataSnapshot()` / `fieldMeta` / watch (aucun composable partagé pour rester calqué sur `CrhDiabeteForm.vue`) ; les onglets reçoivent `:field-meta` et émettent `open-history` / `open-multi-history` vers le formulaire, qui ouvre `ParameterHistoryDialog` / `ParameterMultiHistoryDialog`. Le watch exclut `meta` du snapshot, s'arme en fin de `onMounted`, et neutralise les écritures de synchronisation via le flag fourni `vitalSyncInProgress`.

**Tech Stack:** Vue 3 (`script setup`, `provide`/`inject`, `watch` profond), TypeScript, Element Plus, Vitest + @vue/test-utils, Electron IPC (`useParameterHistory`), `graphify update .`.

---

## Faits vérifiés à ne pas redécouvrir

- Formulaires : `CrhDiabeteForm.vue` (CRH_DIABETE, **référence, RIEN à modifier**), `CrcDiabeteForm.vue` (CRC_DIABETE), `CrcObesiteForm.vue` (CRC_OBESITE), `CrcGestaForm.vue` (CRC_GESTA). `OrdonnanceLibreForm.vue` / `DynamicFormRenderer.vue` = **hors périmètre** (0 `FormPreview`).
- CRH et CRC Diabète n'ont **aucun** onglet Identité (déjà conformes pour l'axe 1). Seul `IdentiteObesiteTab.vue:9-24` porte la section Identité, réutilisée par obésité **et** gesta.
- Types : `crh-diabete.ts:351-357,368,507` a déjà `CrhChampMeta` / `CrhFormMeta` / `meta` / `meta: { champs: {} }`. `crc-diabete.ts:346`, `crc-obesite.ts:193-208`, `crc-gesta.ts:148-163` n'en ont pas.
- CRC Diabète : ses 8 onglets sont partagés avec CRH et supportent **déjà** la prop `fieldMeta` (AdmissionTab:141, ModeVieAtcdTab:369, FicheDiabeteTab:970, BilanInitialTab:507, ExamensComplementairesTab:161, EvolutionMedicaleTab:222, SortieTab:182, OrdonnanceSortieTab:580). Il faut juste câbler le watch/`fieldMeta` dans `CrcDiabeteForm.vue` et passer la prop. Ses dialogues d'historique existent déjà (`CrcDiabeteForm.vue:594/668`, codes `['CRC_DIABETE']` ligne 586).
- Onglets spécifiques à enrichir : **9 obésité** (31 previews), **6 gesta** (19 previews) ≈ 200 objets `FormPreviewField`. Onglets partagés (23 previews) déjà conformes.
- 4 boutons no-op à corriger : `glycemieJeun`, `glycemiePostPrandiale`, `glycosurie` (obésité, `ParametresCliniquesObesiteTab.vue:21/37/96`) et `termeJours` (gesta, `MaterniteGestaTab.vue:183`) — ces paths sont absents de `PARAMETER_META`, donc `openParameterHistory()` sort immédiatement. La correction se fait **côté registre** (Tâche 1), pas côté bouton.
- Gesta n'a **aucun** multi-historique (ni fonction, ni dialogue, ni écoute) : `CrcGestaForm.vue` n'importe ni `ParameterMultiHistoryDialog` ni `PARAMETER_GROUPS`/`fetchParametersHistory`. Obésité a la fonction `openMultiHistory` (`CrcObesiteForm.vue:673`) mais aucun déclencheur (`ParametresCliniquesObesiteTab.vue:487-494` ne déclare que `open-history`).
- `MULTI_GROUP_TITLES` est un `Record<ParameterGroupKey, string>` : il devra être complété dans les **4** formulaires (CRH 711-720, CrcObesite 620-629, CrcDiabete 615-624, CrcGesta à créer) dès que `ParameterGroupKey` est étendu, sinon `tsc` échoue.
- Bouton trompeur : `MaterniteGestaTab.vue:349` (« IMC prégestationnel ») pointe sur `bilanInitial.examenPhysique.imc` (IMC actuel) ; il doit pointer sur la nouvelle clé virtuelle `donneesMaternelles.pregestationnels.imc`. Le bouton « IMC actuel » (`MaterniteGestaTab.vue:368`) reste inchangé.
- `FormPreview.vue:85-112,124-132` : `FormPreviewField` = `{ label, value?, key?, updatedAt?, tracked?, rich?, hideLabel? }` ; la ligne méta n'est rendue **que si `key` est présent**, avec « Modifié le {{ formatUpdatedAt(updatedAt) }} » sinon « Non modifié » si `tracked`.
- Références CRH à copier : `takeDataSnapshot()` 422-426, `fieldMeta` 428-437, watch 439-461, `trackingArmed` 497-499, `vitalSyncInProgress` 382-383 (+ injections `BilanInitialTab.vue:644,740-745` et `OrdonnanceSortieTab.vue:1267,1394-1397`), `openParameterHistory` 690-709, `MULTI_GROUP_TITLES` 711-720, `currentEntriesForPath` 733-754, `mergeWithCurrentEntries` 756-762, `openMultiHistory` 764-792.
- `changedLeafPaths` (`src/utils/field-meta.ts:20-42`) compare les tableaux par `JSON.stringify` et rapporte **le chemin parent du tableau** (ex. `evolutionPonderale.lignes`), jamais un chemin par ligne. Les previews générées par `.map()` doivent donc utiliser le chemin parent comme `key`.
- Registre existant : `ParameterMeta` (`parameter-history.ts:10-20`) = `{ label, format?, extract? }` ; `booleanFormat` 23 ; `seriesExtract(collectionPath, field)` 51-64 (accepte un nom court sous `bilanInitial` ou un chemin pointé depuis la racine) ; `imcSeriesExtract()` 71-85 ; `ratioTTTHSeriesExtract()` 93-110 ; `PARAMETER_GROUPS` 366-426 ; `getFieldValue` 428-436 ; `formatValue` 438-444.
- Calculs gesta disponibles : `imcPregestationnel(poidsPre, taille)` et `prisePoids(poidsActuel, poidsPre)` dans `src/utils/gesta-calculations.ts:7-8,23-25` ; la taille utilisée par l'UI est `bilanInitial.examenPhysique.taille`.
- Conventions : aucun `git add` / `git commit` dans ce plan ; TDD strict (test rouge → implémentation → test vert) pour chaque tâche.

---

## Règles de transformation communes (à respecter dans les 5 tâches)

### R1 — Bloc de suivi à insérer dans chaque formulaire

À insérer **juste après** `const formData = ref<...>(createDefaultFormData())` (CRH : 377 ; CRC Diabète : 335 ; CRC Obésité : 380 ; Gesta : 312) :

```ts
// Consommé par les onglets qui écrivent dans une collection d'historique :
// tant que le flag est posé, l'écriture de synchronisation n'est PAS enregistrée
// comme modification utilisateur dans meta.champs.
const vitalSyncInProgress = ref(false)
provide('vitalSyncInProgress', vitalSyncInProgress)

let lastDataSnapshot = ''
let trackingArmed = false

function takeDataSnapshot(): string {
  const copy = JSON.parse(JSON.stringify(formData.value)) as Record<string, unknown>
  delete copy.meta
  return JSON.stringify(copy)
}

const fieldMeta = computed<Record<string, string>>(() => {
  const out: Record<string, string> = {}
  const champs = formData.value.meta?.champs
  if (champs) {
    for (const [path, entry] of Object.entries(champs)) {
      if (entry?.updatedAt) out[path] = entry.updatedAt
    }
  }
  return out
})

watch(formData, () => {
  const current = takeDataSnapshot()
  if (!trackingArmed) {
    lastDataSnapshot = current
    return
  }
  if (current === lastDataSnapshot) return
  if (vitalSyncInProgress.value) {
    vitalSyncInProgress.value = false
    lastDataSnapshot = current
    return
  }
  const prev = lastDataSnapshot ? (JSON.parse(lastDataSnapshot) as Record<string, unknown>) : {}
  const curr = JSON.parse(current) as Record<string, unknown>
  const now = new Date().toISOString()
  for (const path of changedLeafPaths(prev, curr)) {
    const entry = formData.value.meta.champs[path] ?? (formData.value.meta.champs[path] = { updatedAt: now })
    entry.updatedAt = now
  }
  lastDataSnapshot = current
}, { deep: true })
```

Imports à ajouter : `provide` dans `import { ref, computed, watch, ... } from 'vue'` et `import { changedLeafPaths } from '@/utils/field-meta'`.

Armement : ajouter **en toutes fin** du `onMounted` de chaque formulaire (après la synchronisation des allergies pour CRC Diabète/Obésité) :

```ts
  lastDataSnapshot = takeDataSnapshot()
  trackingArmed = true
```

### R2 — Enrichissement d'un objet `FormPreviewField`

Tout champ d'encart qui dispose d'un path stable passe de :

```ts
{ label: 'Poids', value: fmtNum(d.poids, 'kg'), key: 'bilanInitial.examenPhysique.poids' },
```

à :

```ts
{ label: 'Poids', value: fmtNum(d.poids, 'kg'), key: 'bilanInitial.examenPhysique.poids', updatedAt: metaFor('bilanInitial.examenPhysique.poids'), tracked: !!props.fieldMeta },
```

- Champ déjà moulé sur plusieurs lignes : ajouter `updatedAt` et `tracked` **après** la ligne `key: ...,`.
- Champ sans `key` (ex. `EquilibreGlycemiqueGestaTab` « Hypoglycémies ») : ajouter les **trois** propriétés `key`, `updatedAt`, `tracked`.
- Champ calculé sans feuille stockée (IMC obésité, ratio TT/TH, IMC prégestationnel) : utiliser comme `key` la feuille stockée dont il dépend (`bilanInitial.examenPhysique.poids` pour l'IMC, `bilanInitial.examenPhysique.tourTaille` pour le ratio, `donneesMaternelles.pregestationnels.poidsPregestationnel` pour l'IMC prégestationnel) afin que le timestamp soit réellement mis à jour.
- Champ généré par `.map()` : utiliser le **chemin parent du tableau** (`motifProfil.tentatives`, `evolutionPonderale.lignes`, `priseEnCharge.insulines`, `modeVieAtcd.allergies`, …) conformément au comportement de `changedLeafPaths`.

### R3 — Helper à ajouter dans chaque onglet enrichi

Dans le `<script setup>` de chacun des 15 onglets spécifiques :

```ts
function metaFor(key: string): string | null {
  return props.fieldMeta?.[key] ?? null
}
```

Et, pour les onglets qui portent des boutons d'historique / courbes :

```ts
const emit = defineEmits<{
  change: []
  'open-history': [path: string]
  'open-multi-history': [group: string]
}>()

function forwardHistory(path: string) {
  emit('open-history', path)
}

function forwardMultiHistory(group: string) {
  emit('open-multi-history', group)
}
```

(Adapter l'`defineEmits` existant : ajouter les deux entrées sans supprimer `change` ni `update:examenCliniqueTexte`.)

Passage du formulaire vers l'onglet :

```vue
:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"
```

### R4 — Bouton d'horloge (déclencheur simple)

À insérer à côté du champ correspondant (motif `ParametresCliniquesObesiteTab.vue:16-27`) :

```vue
<div class="field-history">
  <el-input-number v-model="draft.examenPhysique.glycemieJeun" :min="0" :max="8" :step="0.01" :precision="2" controls-position="right" style="width:100%" :disabled="props.readonly" />
  <button
    type="button"
    class="history-th-btn history-field-btn"
    @click.stop="forwardHistory('bilanInitial.examenPhysique.glycemieJeun')"
    :aria-label="'Voir historique Glycémie à jeun'"
    :title="'Voir historique Glycémie à jeun'"
  >
    <el-icon :size="14" class="history-th-icon" aria-hidden="true"><Clock /></el-icon>
  </button>
</div>
```

Importer `Clock` depuis `@element-plus/icons-vue` dans chaque onglet qui n'a pas encore de bouton, et reporter les styles `.field-history`, `.history-field-btn`, `.history-th-btn`, `.history-th-icon` (copiés de `ParametresCliniquesObesiteTab.vue:666-709`) dans le `<style scoped>` si absents.

### R5 — Bouton « Voir courbes » (déclencheur multi)

```vue
<button
  type="button"
  class="history-th-btn"
  @click.stop="forwardMultiHistory('obesiteEvolution')"
  :aria-label="'Voir courbes — Évolution pondérale'"
  :title="'Voir courbes — Évolution pondérale'"
>
  Voir courbes <el-icon :size="14" class="history-th-icon" aria-hidden="true"><Clock /></el-icon>
</button>
```

### Commandes de vérification (à reproduire telles quelles à chaque tâche)

```bash
cd /home/oumar-zenithblox/projects/clinique-diabete-endo
npx vitest run src/composables/__tests__/useParameterHistory.spec.ts 2>&1 | tail -40
npx tsc --noEmit 2>&1 | tail -60
npx vue-tsc --noEmit 2>&1 | tail -60
npx eslint src/utils/parameter-history.ts src/types/crc-diabete.ts src/types/crc-obesite.ts src/types/crc-gesta.ts 2>&1 | tail -40
```

Résultat attendu : **0 test échouant**, **0 erreur TS**, **0 erreur eslint** sur les fichiers touchés. `npx vitest run` (suite complète) en fin de Tâche 5 uniquement.

---

## Tâche 1 — Registre `PARAMETER_META`, groupes, extracteurs et types

**Fichiers modifiés :**
- `src/utils/parameter-history.ts`
- `src/composables/__tests__/useParameterHistory.spec.ts`
- `src/types/crc-diabete.ts`
- `src/types/crc-obesite.ts`
- `src/types/crc-gesta.ts`

### Étape 1 — Tests rouges

Ajouter **exactement** ce bloc à la fin de `src/composables/__tests__/useParameterHistory.spec.ts` (les helpers `rawDoc`, `vitalsFormData`, `vitalsRecord`, `mockIpcInvoke` et `DOC_TYPE_CODES` existent déjà dans le fichier) :

```ts
// ─── Nouveaux paths obésité / gesta ─────────────────────────────────

describe('PARAMETER_META — paths obésité / gesta', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
  })

  it('enregistre les 23 paths du noyau avec un label', async () => {
    const { PARAMETER_META } = await import('@/utils/parameter-history')
    const paths = [
      'bilanInitial.examenPhysique.glycemieJeun',
      'bilanInitial.examenPhysique.glycemiePostPrandiale',
      'bilanInitial.examenPhysique.glycosurie',
      'evolutionPonderale.lignes.poids',
      'evolutionPonderale.lignes.imc',
      'evolutionPonderale.lignes.tourTaille',
      'suivi.controlePonderal',
      'suivi.intensification',
      'bilanInitial.examenPhysique.termeJours',
      'bilanInitial.examenPhysique.prisePoids',
      'equilibreGlycemique.lignes.gaj.resultat',
      'equilibreGlycemique.lignes.pp1h.resultat',
      'equilibreGlycemique.lignes.pp2h.resultat',
      'equilibreGlycemique.hba1c',
      'equilibreGlycemique.hypoglycemies',
      'equilibreGlycemique.hyperglycemies',
      'equilibreGlycemique.equilibre',
      'priseEnCharge.protocole.insulatardMatin',
      'priseEnCharge.protocole.insulatardSoir',
      'priseEnCharge.protocole.lenteSoir',
      'priseEnCharge.insulines.dose',
      'conclusion.decision',
      'donneesMaternelles.pregestationnels.imc',
    ]
    for (const path of paths) {
      expect(PARAMETER_META[path], `path manquant: ${path}`).toBeDefined()
      expect(PARAMETER_META[path].label.length).toBeGreaterThan(0)
    }
  })

  it('extrait glycemieJeun / glycemiePostPrandiale / glycosurie depuis vitalSignsHistory', async () => {
    mockIpcInvoke.mockResolvedValue([
      rawDoc({
        formData: vitalsFormData([
          vitalsRecord({
            date: '2025-04-01T08:00:00.000Z',
            glycemieJeun: 1.1,
            glycemiePostPrandiale: 1.6,
            glycosurie: '++',
            glucosurie: '+',
          }),
        ]),
      }),
    ])

    const a = await fetchParameterHistory(1, DOC_TYPE_CODES, 'bilanInitial.examenPhysique.glycemieJeun')
    const b = await fetchParameterHistory(1, DOC_TYPE_CODES, 'bilanInitial.examenPhysique.glycemiePostPrandiale')
    const c = await fetchParameterHistory(1, DOC_TYPE_CODES, 'bilanInitial.examenPhysique.glycosurie')

    expect(a[0]).toMatchObject({ value: 1.1, date: '2025-04-01T08:00:00.000Z' })
    expect(b[0]).toMatchObject({ value: 1.6, date: '2025-04-01T08:00:00.000Z' })
    expect(c[0]).toMatchObject({ value: '++', date: '2025-04-01T08:00:00.000Z' })
  })

  it('extrait les séries evolutionPonderale.lignes depuis un chemin pointé', async () => {
    mockIpcInvoke.mockResolvedValue([
      rawDoc({
        formData: JSON.stringify({
          evolutionPonderale: {
            lignes: [
              { _key: 'l-1', date: '2025-02-01T08:00:00.000Z', poids: 92, imc: 31.2, tourTaille: 108 },
              { _key: 'l-2', date: '2025-03-01T08:00:00.000Z', poids: 90, imc: 30.5, tourTaille: 106 },
            ],
          },
        }),
      }),
    ])

    const poids = await fetchParameterHistory(1, DOC_TYPE_CODES, 'evolutionPonderale.lignes.poids')
    const imc = await fetchParameterHistory(1, DOC_TYPE_CODES, 'evolutionPonderale.lignes.imc')
    const tt = await fetchParameterHistory(1, DOC_TYPE_CODES, 'evolutionPonderale.lignes.tourTaille')

    expect(poids.map((e) => e.value)).toEqual([90, 92])
    expect(imc.map((e) => e.value)).toEqual([30.5, 31.2])
    expect(tt.map((e) => e.value)).toEqual([106, 108])
    expect(poids[0].date).toBe('2025-03-01T08:00:00.000Z')
  })

  it('extrait la prise de poids = poids de la mesure − poids prégestationnel', async () => {
    mockIpcInvoke.mockResolvedValue([
      rawDoc({
        formData: JSON.stringify({
          donneesMaternelles: { pregnestationnels: { poidsPregestationnel: 60 } },
          bilanInitial: {
            vitalSignsHistory: [
              { _key: 'vs-1', date: '2025-01-10T08:00:00.000Z', poids: 65 },
              { _key: 'vs-2', date: '2025-02-10T08:00:00.000Z', poids: 66.4 },
            ],
          },
        }),
      }),
    ])

    const entries = await fetchParameterHistory(1, DOC_TYPE_CODES, 'bilanInitial.examenPhysique.prisePoids')
    expect(entries.map((e) => e.value)).toEqual([6.4, 5])
  })

  it('extrait les doses d’insuline (date = dateEntree, valeur = insuline — dose — horaire)', async () => {
    mockIpcInvoke.mockResolvedValue([
      rawDoc({
        formData: JSON.stringify({
          admission: { dateEntree: '2025-05-02' },
          priseEnCharge: {
            insulines: [
              { _key: 'i-1', insuline: 'Insulatard', dose: 12, horaire: 'matin' },
              { _key: 'i-2', insuline: 'Lente', dose: 8, horaire: 'soir' },
            ],
          },
        }),
      }),
    ])

    const entries = await fetchParameterHistory(1, DOC_TYPE_CODES, 'priseEnCharge.insulines.dose')
    expect(entries.map((e) => e.value)).toEqual([
      'Insulatard — 12 UI — matin',
      'Lente — 8 UI — soir',
    ])
    expect(entries[0].date).toBe('2025-05-02')
  })

  it('extrait l’IMC prégestationnel (poids prégestationnel + taille du bilan)', async () => {
    mockIpcInvoke.mockResolvedValue([
      rawDoc({
        formData: JSON.stringify({
          admission: { dateEntree: '2025-05-02' },
          donneesMaternelles: { pregnestationnels: { poidsPregestationnel: 70 } },
          bilanInitial: { examenPhysique: { taille: 175, imc: 99 } },
        }),
      }),
    ])

    const entries = await fetchParameterHistory(1, DOC_TYPE_CODES, 'donneesMaternelles.pregestationnels.imc')
    expect(entries).toHaveLength(1)
    expect(entries[0].value).toBe(22.9)
    expect(entries[0].value).not.toBe(99)
  })

  it('expose les 5 nouveaux groupes et leurs cardinalités', () => {
    expect(PARAMETER_GROUPS.obesiteEvolution).toHaveLength(3)
    expect(PARAMETER_GROUPS.obesiteSuivi).toHaveLength(2)
    expect(PARAMETER_GROUPS.equilibreGesta).toHaveLength(7)
    expect(PARAMETER_GROUPS.insulinotherapieGesta).toHaveLength(4)
    expect(PARAMETER_GROUPS.conclusionGesta).toHaveLength(1)
  })
})
```

Commande attendue en échec (le fichier `parameter-history.spec.ts` n'existe pas encore, on utilise celui du composable) :

```bash
npx vitest run src/composables/__tests__/useParameterHistory.spec.ts 2>&1 | tail -40
```

Résultat attendu : échecs sur `PARAMETER_META[path]` undefined et `PARAMETER_GROUPS.*` undefined.

### Étape 2 — Implémentation `src/utils/parameter-history.ts`

2.1 Ajouter en haut de fichier (à côté de l'import existant) :

```ts
import { imcPregestationnel, prisePoids } from '@/utils/gesta-calculations'
```

2.2 Insérer les trois extracteurs **après** `ratioTTTHSeriesExtract()` (après la ligne 110) :

```ts
/**
 * Gesta — prise de poids (`vitalSignsHistory[].poids` − poids prégestationnel).
 * Une entrée par mesure datée ; les mesures sans date ou sans poids sont
 * ignorées. Le poids prégestationnel est lu une fois pour tout le document.
 */
function prisePoidsSeriesExtract(): (formData: Record<string, any>) => Array<{ date: string; value: unknown }> {
  return (formData: Record<string, any>) => {
    const collection: any[] | undefined = formData?.bilanInitial?.vitalSignsHistory
    const pre = formData?.donneesMaternelles?.pregestationnels?.poidsPregestationnel
    if (!Array.isArray(collection) || pre == null || pre === '') return []
    const result: Array<{ date: string; value: unknown }> = []
    for (const r of collection) {
      if (r?.date == null || r.date === '' || r.poids == null || r.poids === '') continue
      const value = prisePoids(Number(r.poids), Number(pre))
      if (value != null && !Number.isNaN(value)) result.push({ date: String(r.date), value })
    }
    return result
  }
}

/**
 * Gesta — une entrée par ligne de `priseEnCharge.insulines`, datée de la date
 * d'entrée du document. La valeur concatène insuline, dose et horaire pour
 * rester lisible dans le dialogue (la dose seule serait ambiguë).
 */
function insulinesDoseSeriesExtract(): (formData: Record<string, any>) => Array<{ date: string; value: unknown }> {
  return (formData: Record<string, any>) => {
    const lignes = getFieldValue(formData, 'priseEnCharge.insulines') as any[] | undefined
    if (!Array.isArray(lignes)) return []
    const date = String(getFieldValue(formData, 'admission.dateEntree') ?? new Date().toISOString())
    const result: Array<{ date: string; value: unknown }> = []
    for (const l of lignes) {
      if (l?.dose == null || l.dose === '') continue
      const insuline = String(l.insuline ?? '').trim() || '—'
      const horaire = String(l.horaire ?? '').trim() || '—'
      result.push({ date, value: `${insuline} — ${l.dose} UI — ${horaire}` })
    }
    return result
  }
}

/**
 * Gesta — IMC prégestationnel virtuel, calculé comme dans l'UI :
 * `imcPregestationnel(poidsPregestationnel, bilanInitial.examenPhysique.taille)`.
 * Aucune valeur stockée n'est lue ; la date est celle d'entrée du document.
 */
function imcPreSeriesExtract(): (formData: Record<string, any>) => Array<{ date: string; value: unknown }> {
  return (formData: Record<string, any>) => {
    const poids = getFieldValue(formData, 'donneesMaternelles.pregestationnels.poidsPregestationnel') as number | null
    const taille = getFieldValue(formData, 'bilanInitial.examenPhysique.taille') as number | null
    if (poids == null || taille == null) return []
    const imc = imcPregestationnel(Number(poids), Number(taille))
    if (imc == null || Number.isNaN(imc)) return []
    const date = String(getFieldValue(formData, 'admission.dateEntree') ?? new Date().toISOString())
    return [{ date, value: imc }]
  }
}
```

2.3 Ajouter les **23 entrées** dans `PARAMETER_META`, juste avant sa fermeture (après la ligne `'sortie.conclusionSortie': ...`) :

```ts
  // ── Obésité ──────────────────────────────────────────────────────
  'bilanInitial.examenPhysique.glycemieJeun': { label: 'Glycémie à jeun (g/L)', extract: seriesExtract('vitalSignsHistory', 'glycemieJeun') },
  'bilanInitial.examenPhysique.glycemiePostPrandiale': { label: 'Glycémie post-prandiale (g/L)', extract: seriesExtract('vitalSignsHistory', 'glycemiePostPrandiale') },
  // Attention : `glycosurie` (obésité) ≠ `glucosurie` (CRH).
  'bilanInitial.examenPhysique.glycosurie': { label: 'Glycosurie', extract: seriesExtract('vitalSignsHistory', 'glycosurie') },
  'evolutionPonderale.lignes.poids': { label: 'Poids (kg)', extract: seriesExtract('evolutionPonderale.lignes', 'poids') },
  'evolutionPonderale.lignes.imc': { label: 'IMC (kg/m²)', extract: seriesExtract('evolutionPonderale.lignes', 'imc') },
  'evolutionPonderale.lignes.tourTaille': { label: 'Tour de taille (cm)', extract: seriesExtract('evolutionPonderale.lignes', 'tourTaille') },
  'suivi.controlePonderal': { label: 'Contrôle pondéral' },
  'suivi.intensification': { label: 'Intensification thérapeutique', format: booleanFormat },
  // ── Diabète gestationnel ────────────────────────────────────────
  'bilanInitial.examenPhysique.termeJours': { label: 'Terme (jours)', extract: seriesExtract('vitalSignsHistory', 'termeJours') },
  'bilanInitial.examenPhysique.prisePoids': { label: 'Prise de poids (kg)', extract: prisePoidsSeriesExtract() },
  'equilibreGlycemique.lignes.gaj.resultat': { label: 'Glycémie à jeun (g/L)' },
  'equilibreGlycemique.lignes.pp1h.resultat': { label: 'Glycémie PP 1 h (g/L)' },
  'equilibreGlycemique.lignes.pp2h.resultat': { label: 'Glycémie PP 2 h (g/L)' },
  'equilibreGlycemique.hba1c': { label: 'HbA1c (%)' },
  'equilibreGlycemique.hypoglycemies': { label: 'Hypoglycémies', format: booleanFormat },
  'equilibreGlycemique.hyperglycemies': { label: 'Hyperglycémies', format: booleanFormat },
  'equilibreGlycemique.equilibre': { label: 'Équilibre glycémique' },
  'priseEnCharge.protocole.insulatardMatin': { label: 'Insulatard – matin (UI)' },
  'priseEnCharge.protocole.insulatardSoir': { label: 'Insulatard – soir (UI)' },
  'priseEnCharge.protocole.lenteSoir': { label: 'Insuline lente – soir (UI)' },
  'priseEnCharge.insulines.dose': { label: 'Insulines (doses)', extract: insulinesDoseSeriesExtract() },
  'conclusion.decision': { label: 'Décision thérapeutique' },
  'donneesMaternelles.pregestationnels.imc': { label: 'IMC prégestationnel (kg/m²)', extract: imcPreSeriesExtract() },
```

2.4 Remplacer la ligne 364 par :

```ts
export type ParameterGroupKey = 'vitals' | 'glasgow' | 'douleur' | 'ficheTabac' | 'ficheSubstance' | 'traitementMeds' | 'traitementHabituel' | 'surveillance' | 'obesiteEvolution' | 'obesiteSuivi' | 'equilibreGesta' | 'insulinotherapieGesta' | 'conclusionGesta'
```

2.5 Ajouter **avant la fermeture** de `PARAMETER_GROUPS` (après le bloc `surveillance`, ligne 425) :

```ts
  obesiteEvolution: [
    'evolutionPonderale.lignes.poids',
    'evolutionPonderale.lignes.imc',
    'evolutionPonderale.lignes.tourTaille',
  ],
  obesiteSuivi: [
    'suivi.controlePonderal',
    'suivi.intensification',
  ],
  equilibreGesta: [
    'equilibreGlycemique.lignes.gaj.resultat',
    'equilibreGlycemique.lignes.pp1h.resultat',
    'equilibreGlycemique.lignes.pp2h.resultat',
    'equilibreGlycemique.hba1c',
    'equilibreGlycemique.hypoglycemies',
    'equilibreGlycemique.hyperglycemies',
    'equilibreGlycemique.equilibre',
  ],
  insulinotherapieGesta: [
    'priseEnCharge.protocole.insulatardMatin',
    'priseEnCharge.protocole.insulatardSoir',
    'priseEnCharge.protocole.lenteSoir',
    'priseEnCharge.insulines.dose',
  ],
  conclusionGesta: [
    'conclusion.decision',
  ],
```

2.6 **Exclus volontairement du registre** (à documenter tel quel dans un commentaire juste après `PARAMETER_META`) :

```ts
// Hors du noyau historisé : texte libre et anamnèse statique, dates administratives,
// `conclusion.imc` (redondant avec bilanInitial.examenPhysique.imc / IMC prégestationnel)
// et `suivi.parametres.*` (déjà couvert via bilanInitial.vitalSignsHistory).
```

### Étape 3 — Types : `meta.champs` dans les 3 CRC

Pour **chacun** des trois fichiers, ajouter juste avant l'interface `Crc*FormData` :

```ts
export interface CrcChampMeta {
  updatedAt: string
}

export interface CrcFormMeta {
  champs: Record<string, CrcChampMeta>
}
```

Puis ajouter `meta: CrcFormMeta` comme dernière propriété de l'interface (après `ordonnanceSortie: PrescriptionSortie[]`) et `meta: { champs: {} },` comme dernière propriété du retour de `createDefaultFormData()` (après `ordonnanceSortie: [],`).

Points d'ancrage vérifiés :
- `src/types/crc-diabete.ts` : interface ligne 346-355, retour ligne 480 (`ordonnanceSortie: [],`), fermeture ligne 491.
- `src/types/crc-obesite.ts` : interface ligne 193-208, retour ligne 376, fermeture ligne 377.
- `src/types/crc-gesta.ts` : interface ligne 148-163, retour ligne 352, fermeture ligne 353.

> `mergeFormData()` des 3 formulaires itère sur `Object.keys(defaults())` : `meta` sera donc fusionné automatiquement et les `champs` sauvegardés seront préservés exactement comme dans CRH (test « preserves meta.champs across mergeFormData »).

### Étape 4 — Tests verts

```bash
npx vitest run src/composables/__tests__/useParameterHistory.spec.ts 2>&1 | tail -40
npx tsc --noEmit 2>&1 | tail -60
npx eslint src/utils/parameter-history.ts src/types/crc-diabete.ts src/types/crc-obesite.ts src/types/crc-gesta.ts 2>&1 | tail -40
```

Résultat attendu : tous les tests passent (y compris les 64 tests existants de `useParameterHistory.spec.ts`), 0 erreur TS/eslint.

- [ ] Tâche 1 terminée

---

## Tâche 2 — CRC Diabète : câblage du suivi et passage de `fieldMeta`

**Fichier modifié :** `src/components/patients/CrcDiabeteForm.vue`, `src/components/patients/__tests__/CrcDiabeteForm.spec.ts`

### Étape 1 — Test rouge

Ajouter à la fin de `src/components/patients/__tests__/CrcDiabeteForm.spec.ts` :

```ts
describe('CRC Diabète — field meta (pattern CRH)', () => {
  function wrap(modelValue: Record<string, any> = {}) {
    return mount(CrcDiabeteForm, {
      props: {
        modelValue,
        readonly: false,
        contactId: '42',
        contactDisplay: 'Test Patient',
        documentId: 'doc-abc',
      },
      global: { stubs: EL_STUBS },
    })
  }

  it('enregistre un timestamp après une modification post-montage', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    vm.formData.admission.serviceAccueil = 'Cardiologie'
    await nextTick()
    const entry = vm.formData.meta.champs['admission.serviceAccueil']
    expect(entry).toBeDefined()
    expect(entry.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
  })

  it('ne timestamp pas les valeurs initialisées au montage', async () => {
    const wrapper = wrap({ admission: { dateEntree: '2025-01-15', serviceAccueil: 'Cardiologie' } })
    await flushPromises()
    const vm = wrapper.vm as any
    expect(vm.formData.meta.champs['admission.dateEntree']).toBeUndefined()
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toBeUndefined()
  })

  it('préserve meta.champs lors du mergeFormData', async () => {
    const wrapper = wrap({
      admission: { serviceAccueil: 'Cardiologie' },
      meta: { champs: { 'admission.serviceAccueil': { updatedAt: '2026-01-01T10:00:00.000Z' } } },
    })
    await flushPromises()
    const vm = wrapper.vm as any
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toEqual({ updatedAt: '2026-01-01T10:00:00.000Z' })
  })

  it('expose fieldMeta et couvre toutes les clés de MULTI_GROUP_TITLES', async () => {
    const wrapper = wrap({
      meta: { champs: { 'admission.dateEntree': { updatedAt: '2026-01-01T10:00:00.000Z' } } },
    })
    await flushPromises()
    const vm = wrapper.vm as any
    expect(vm.fieldMeta['admission.dateEntree']).toBe('2026-01-01T10:00:00.000Z')
    expect(Object.keys(vm.MULTI_GROUP_TITLES)).toHaveLength(13)
  })
})
```

```bash
npx vitest run src/components/patients/__tests__/CrcDiabeteForm.spec.ts 2>&1 | tail -40
```

Résultat attendu : `formData.meta` undefined / `fieldMeta` undefined / `MULTI_GROUP_TITLES` incomplet.

### Étape 2 — Implémentation

2.1 Ligne 276 : `import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'` → ajouter `provide`.
2.2 Après l'import `formatMedecinName` (ligne 286), ajouter `import { changedLeafPaths } from '@/utils/field-meta'`.
2.3 Insérer le bloc **R1** après `const formData = ref<CrcDiabeteFormData>(createDefaultFormData())` (ligne 335).
2.4 Ajouter les deux lignes d'armement **à la fin du `onMounted`**, juste après le bloc de synchronisation des allergies (ligne 369), avant le `})` ligne 370.
2.5 Remplacer `MULTI_GROUP_TITLES` (lignes 615-624) par le bloc complet des 13 clés :

```ts
const MULTI_GROUP_TITLES: Record<ParameterGroupKey, string> = {
  vitals: 'Vitaux',
  glasgow: 'Glasgow',
  douleur: 'Douleur',
  ficheTabac: 'Tabac',
  ficheSubstance: 'Substance',
  traitementMeds: 'Traitement – Médicaments',
  traitementHabituel: 'Traitement habituel',
  surveillance: 'Surveillance glycémique',
  obesiteEvolution: 'Évolution pondérale',
  obesiteSuivi: 'Suivi obésité',
  equilibreGesta: 'Équilibre glycémique (grossesse)',
  insulinotherapieGesta: 'Insulinothérapie (grossesse)',
  conclusionGesta: 'Conclusion (grossesse)',
}
```

2.6 Passer `:field-meta="fieldMeta"` aux 8 onglets partagés. Remplacements exacts dans le template :

| Ligne | Ancien début de balise | Nouveau début de balise |
|---|---|---|
| 70 | `<AdmissionTab` | `<AdmissionTab\n          :field-meta="fieldMeta"` |
| 86 | `<ModeVieAtcdTab :data="formData.modeVieAtcd" @change="onFieldChange" />` | `<ModeVieAtcdTab :data="formData.modeVieAtcd" :field-meta="fieldMeta" @change="onFieldChange" />` |
| 97 | `<FicheDiabeteTab :data="formData.ficheDiabete"` | `<FicheDiabeteTab :field-meta="fieldMeta" :data="formData.ficheDiabete"` |
| 111 | `<BilanInitialTab :data="formData.bilanInitial" @change=...` | `<BilanInitialTab :data="formData.bilanInitial" :field-meta="fieldMeta" @change=...` |
| 123 | `<ExamensComplementairesTab :data="formData.examensComplementaires"` | `<ExamensComplementairesTab :field-meta="fieldMeta" :data="formData.examensComplementaires"` |
| 135 | `<EvolutionMedicaleTab` | `<EvolutionMedicaleTab\n          :field-meta="fieldMeta"` |
| 157 | `<OrdonnanceSortieTab` | `<OrdonnanceSortieTab\n          :field-meta="fieldMeta"` |
| 178 | `<SortieTab :data="formData.sortie" :readonly="readonly"` | `<SortieTab :data="formData.sortie" :readonly="readonly" :field-meta="fieldMeta"` |

`AnnexeTab` ne prend pas `fieldMeta` : ne pas lui ajouter la prop.

### Étape 3 — Tests verts

```bash
npx vitest run src/components/patients/__tests__/CrcDiabeteForm.spec.ts 2>&1 | tail -40
npx tsc --noEmit 2>&1 | tail -60
npx vue-tsc --noEmit 2>&1 | tail -60
npx eslint src/components/patients/CrcDiabeteForm.vue src/components/patients/__tests__/CrcDiabeteForm.spec.ts 2>&1 | tail -40
```

- [ ] Tâche 2 terminée

---

## Tâche 3 — CRC Obésité : nettoyage Identité, suivi, enrichissement des 9 onglets et multi

**Fichiers modifiés :** `CrcObesiteForm.vue`, `IdentiteObesiteTab.vue`, les 8 autres onglets `obesite/*.vue`, `CrcObesiteForm.spec.ts` (nouveau), `IdentiteObesiteTab.spec.ts` (nouveau).

### Étape 1 — Tests rouges

Créer `src/components/patients/__tests__/IdentiteObesiteTab.spec.ts` (contrôle de l'axe 1) :

```ts
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import IdentiteObesiteTab from '../obesite/IdentiteObesiteTab.vue'

const mockActivePatient = { value: null }

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({ activePatient: mockActivePatient }),
}))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: vi.fn().mockResolvedValue([]) }))
vi.mock('@/composables/useCrhDiabeteCalculations', () => ({
  useCrhDiabeteCalculations: () => ({ calcAge: vi.fn().mockReturnValue(45) }),
}))
vi.mock('@/composables/useLocalites', () => ({
  useLocalites: () => ({ localites: { value: [] }, fetchLocalites: vi.fn().mockResolvedValue(undefined) }),
}))

const STUBS = {
  StagedCollapsibleSection: {
    template: '<div class="staged"><slot :draft="{}" /></div>',
    methods: { open() {} },
  },
  FormPreview: {
    template: '<div class="form-preview"><slot /></div>',
    props: ['title', 'fields', 'variant', 'hideHeader'],
  },
  'el-form': { template: '<form><slot /></form>' },
  'el-row': { template: '<div><slot /></div>' },
  'el-col': { template: '<div><slot /></div>' },
  'el-form-item': { template: '<div><slot /></div>' },
  'el-input': { template: '<input />' },
  'el-date-picker': { template: '<input />' },
  'el-select': { template: '<select><slot /></select>' },
  'el-option': { template: '<option />' },
  'el-radio-group': { template: '<div><slot /></div>' },
  'el-radio': { template: '<label><slot /></label>' },
}

function wrap() {
  return mount(IdentiteObesiteTab, {
    props: {
      data: { dateEntree: '2025-01-01', serviceAccueil: 'Cardiologie' },
      infos: {},
      readonly: false,
    },
    global: { stubs: STUBS },
  })
}

describe('IdentiteObesiteTab — axe 1', () => {
  it('ne rend plus de section ni de preview « Identité »', () => {
    const wrapper = wrap()
    expect(wrapper.text()).not.toContain('Identité')
    expect(wrapper.text()).not.toContain('Lecture seule depuis le contexte patient')
  })

  it('ne déclare plus la prop dateEntree (déjà dans l’en-tête)', () => {
    const wrapper = wrap()
    expect(wrapper.props('dateEntree')).toBeUndefined()
  })
})
```

Créer `src/components/patients/__tests__/CrcObesiteForm.spec.ts` avec les mêmes mocks que `CrcDiabeteForm.spec.ts` (copier les lignes 1-128 en remplaçant `exportCrcDiabetePdf` par `exportCrcObesitePdf` et en supprimant le mock `useCrhDiabeteCalculations`, inutilisé par `CrcObesiteForm`) puis ajouter :

```ts
describe('CRC Obésité — field meta et multi', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
    mockIpcInvoke.mockResolvedValue([])
  })

  function wrap(modelValue: Record<string, any> = {}) {
    return mount(CrcObesiteForm, {
      props: { modelValue, readonly: false, contactId: '42', contactDisplay: 'Test Patient', documentId: 'doc-abc' },
      global: { stubs: EL_STUBS },
    })
  }

  it('trace meta.champs après modification et arme le watch après le mount', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    vm.formData.admission.serviceAccueil = 'Endocrinologie'
    await nextTick()
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toBeDefined()
    expect(vm.fieldMeta['admission.serviceAccueil']).toBe(
      vm.formData.meta.champs['admission.serviceAccueil'].updatedAt,
    )
  })

  it('couvre les 13 titres de groupes', async () => {
    const wrapper = wrap()
    await flushPromises()
    expect(Object.keys((wrapper.vm as any).MULTI_GROUP_TITLES)).toHaveLength(13)
  })

  it('ouvre le multi-historique du groupe obesiteEvolution', async () => {
    const wrapper = wrap()
    await flushPromises()
    await (wrapper.vm as any).openMultiHistory('obesiteEvolution')
    expect((wrapper.vm as any).multiHistoryTitle).toContain('Évolution pondérale')
    expect((wrapper.vm as any).multiHistoryDialogOpen).toBe(true)
  })
})
```

```bash
npx vitest run src/components/patients/__tests__/IdentiteObesiteTab.spec.ts src/components/patients/__tests__/CrcObesiteForm.spec.ts 2>&1 | tail -50
```

### Étape 2 — `IdentiteObesiteTab.vue` : retrait de la section Identité

2.1 Supprimer **le bloc lignes 9-24** (le `StagedCollapsibleSection title="Identité"` avec son contenu et le `<div class="section-preview"><FormPreview title="Identité" … /></div>`). Le premier élément du template devient le `StagedCollapsibleSection title="Détails / date d'admission"` (ligne 26).

2.2 Mettre à jour le commentaire d'en-tête (lignes 1-6) pour retirer la mention de la section Identité et conserver la description des sections restantes.

2.3 Supprimer les computeds devenus orphelins : `displayName` (171-175), `patientAge` (176-182), `ageLabel` (183), `sexeLabel` (184-189), `telephoneLabel` (190), `quartierLabel` (191), `residenceLabel` (192-204), `identitePreviewFields` (209-216).

2.4 Imports : supprimer `onMounted` de l'import Vue ; supprimer `usePatientContext`, `useCrhDiabeteCalculations`, `useLocalites` et `interface DoctorOption`? **Conserver** `interface DoctorOption`, `ipcInvoke`, `doctors`, `formatDocLabel` et le `onMounted` qui charge les médecins (utilisés ligne 105). Retirer uniquement `fetchLocalites` de l'appel et le `try { await fetchLocalites() } catch` du `onMounted` (ligne 259). `formatDate` reste utilisé par `sejourPreviewFields` (ligne 218).

2.5 Props : retirer `dateEntree: string` de `defineProps` (ligne 134).

2.6 Dans `CrcObesiteForm.vue` **et** `CrcGestaForm.vue`, retirer la ligne `:date-entree="formData.admission.dateEntree"` des deux invocations de `<IdentiteObesiteTab>` (lignes 61 et 50 respectivement).

### Étape 3 — `CrcObesiteForm.vue` : suivi, multi, passage des props

3.1 Imports : ajouter `provide` à l'import Vue (ligne 319) et `import { changedLeafPaths } from '@/utils/field-meta'` après `formatMedecinName`.
3.2 Insérer le bloc **R1** après `const formData = ref<CrcObesiteFormData>(createDefaultFormData())` (ligne 380).
3.3 Armer le watch en fin de `onMounted`, après le bloc allergies (ligne 414).
3.4 Remplacer `MULTI_GROUP_TITLES` (620-629) par le bloc 13 clés de la Tâche 2.
3.5 Template — pour chaque onglet, ajouter `:field-meta="fieldMeta"` ; ajouter les écouteurs d'historique là où l'onglet les émet :

| Onglet | Ligne | Ajout exact |
|---|---|---|
| `IdentiteObesiteTab` | 58 | `:field-meta="fieldMeta"` |
| `MotifProfilObesiteTab` | 76 | `:field-meta="fieldMeta"` |
| `AntecedentsObesiteTab` | 87 | `:field-meta="fieldMeta"` |
| `ParametresCliniquesObesiteTab` | 101 | `:field-meta="fieldMeta"` (garde `@open-history`) **+** `@open-multi-history="openMultiHistory"` |
| `ComportementAlimentaireObesiteTab` | 120 | `:field-meta="fieldMeta"` |
| `PsySocialObjectifsObesiteTab` | 132 | `:field-meta="fieldMeta"` |
| `ConclusionProjetObesiteTab` | 149 | `:field-meta="fieldMeta"` |
| `SuiviObesiteTab` | 168 | `:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"` |
| `EvolutionPonderaleObesiteTab` | 187 | `:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"` |
| `ExamensComplementairesTab` | 199 | `:field-meta="fieldMeta"` |
| `OrdonnanceSortieTab` | 213 | `:field-meta="fieldMeta"` |

3.6 Garde-fou : ajouter `import { inject, type Ref } from 'vue'` et, dans `ParametresCliniquesObesiteTab.vue`, `SuiviObesiteTab.vue`, déclarer `const vitalSyncInProgress = inject<Ref<boolean> | undefined>('vitalSyncInProgress', undefined)` puis, autour de chaque mutation de `data.vitalSignsHistory` (`saveVitalEntry`, `editVitalEntry`, `deleteVitalEntry` dans `ParametresCliniquesObesiteTab` ; `syncHistory` dans `SuiviObesiteTab`) :

```ts
  if (vitalSyncInProgress) vitalSyncInProgress.value = true
  try {
    // ...mutation existante...
  } finally {
    if (vitalSyncInProgress) queueMicrotask(() => { vitalSyncInProgress.value = false })
  }
```

> OrdonnanceSortieTab injecte déjà le flag (ligne 1267) : aucune modification à y faire.

### Étape 4 — Enrichissement des 9 onglets obésité

Pour **chacun** des 9 fichiers, appliquer **R2** (tous les champs des encarts) + **R3** (`metaFor`, `open-history`, `open-multi-history`, `forwardHistory`, `forwardMultiHistory`) + **R4** (boutons d'horloge sur les champs du noyau) + **R5** (déclencheurs multi). Tableau exhaustif des paths à utiliser :

| Onglet | Paths des encarts (un par champ) | Groupe multi | Déclencheur multi à placer |
|---|---|---|---|
| `IdentiteObesiteTab.vue` | `admission.dateEntree`, `admission.serviceAccueil`, `informationsComplementaires.profession`, `.residence`, `.villageNaissance`, `.sousPrefecture`, `.prefecture`, `.telephones`, `.mail`, `.personneConfiance`, `.lienParente`, `.telephoneConfiance`, `.typeContact`, `.premierContactMotif`, `.mecanismeContact`, `.mecanismeAutres`, `.medecinAccueil`, `admission.medecinTraitantNom`, `admission.interneIPANom` (les 6 champs « Nom / Prénoms » … « Commune » disparaissent avec la section) | — | — |
| `MotifProfilObesiteTab.vue` | `motifProfil.motifs`, `.prisePoidsMois`, `.prisePoidsAnnee`, `.poidsPlusBas`, `.poidsPlusHaut`, `motifProfil.tentatives` (pour toutes les lignes) | — | — |
| `AntecedentsObesiteTab.vue` | `modeVieAtcd.medicaux`, `.medicauxAutres`, `.chirurgicaux`, `.traitements`, `.traitementsAutres`, `.familiaux`, `.familiauxAutres`, `modeVieAtcd.allergies`, `modeVieAtcd.antecedents`, `.tabac`, `.alcool`, `.alcoolDetail`, `.addictionsAutres` | — | — |
| `ParametresCliniquesObesiteTab.vue` | `bilanInitial.examenPhysique.*` (16 champs existants ; pour IMC utiliser `...poids`, pour Ratio utiliser `...tourTaille`) | `vitals` | Bouton R5 dans `history-collapse__header` (ajouter à côté de « Enregistrer une mesure ») |
| `ComportementAlimentaireObesiteTab.vue` | `comportementAlimentaire.petitDejeuner`, `.dejeuner`, `.diner`, `.grignotage`, `.mangeVite`, `.satiate`, `.hyperphagie`, `.hyperphagieFrequenceSemaine`, `.grignotageEmotionnel`, `.boissons`, `.boissonsQuantite`, `.complementsNutritionnels`, `.complementsDetail`, `.activitePhysique`, `.activiteType`, `.activiteDureeMin`, `.activiteFrequence`, `.activiteFrequenceUnite` | — | — |
| `PsySocialObjectifsObesiteTab.vue` | `psySocial.ressentiPoids`, `.consultations`, `.consultationsAutres`, `.stressNiveau`, `.situationProfessionnelle`, `.soutienMaison`, `.difficulteAchatFruitsLegumes`, `objectifsPonderaux.poidsCible`, `.tourTailleCible`, `.tourHancheCible`, `.delaiMois`, `.delaiAnnee` | — | — |
| `ConclusionProjetObesiteTab.vue` | `conclusion.examenClinique`, `.typeConclusion`, `.imc` (EXCLU du registre : key = `bilanInitial.examenPhysique.poids`), `.origine`, `.terrain`, `.facteursAggravants`, `.commentaires`, `projetTherapeutique.niveau`, `projetTherapeutique.niveaux.*.etapes`, `projetTherapeutique.niveaux.*.commentaire` | — | — |
| `SuiviObesiteTab.vue` | `suivi.dateConsultation`, `.plaintes`, `suivi.parametres.*` (12 champs, **non historisés** mais `tracked` avec key), `.autres`, `.examenCliniqueJour`, `.conclusion`, `.controlePonderal`, `.facteursFavorisants`, `.facteursDetail`, `.rappelEducatif`, `.intensification` | `obesiteSuivi` | Bouton R5 dans l'encart « Examen clinique / Conclusion » |
| `EvolutionPonderaleObesiteTab.vue` | `evolutionPonderale.lignes` (une clé parent pour toutes les lignes) | `obesiteEvolution` | Bouton R5 dans l'en-tête du `CollapsibleSection` |

Détail des 4 boutons no-op : ils émettent déjà les bons paths (`bilanInitial.examenPhysique.glycemieJeun` ligne 21, `.glycemiePostPrandiale` ligne 37, `.glycosurie` ligne 96) ; ils deviennent fonctionnels dès la Tâche 1. Ajouter uniquement les boutons manquants pour `suivi.controlePonderal` et `suivi.intensification` (dans `SuiviObesiteTab`, encart « Examen clinique ») et les 3 champs `evolutionPonderale.lignes.*` (via le bouton multi de l'onglet Évolution pondérale).

### Étape 5 — Tests verts

```bash
npx vitest run src/components/patients/__tests__/IdentiteObesiteTab.spec.ts src/components/patients/__tests__/CrcObesiteForm.spec.ts 2>&1 | tail -50
npx tsc --noEmit 2>&1 | tail -60
npx vue-tsc --noEmit 2>&1 | tail -60
npx eslint src/components/patients/CrcObesiteForm.vue src/components/patients/obesite/ src/components/patients/__tests__/IdentiteObesiteTab.spec.ts src/components/patients/__tests__/CrcObesiteForm.spec.ts 2>&1 | tail -60
```

- [ ] Tâche 3 terminée

---

## Tâche 4 — CRC Gesta : suivi, dialogue multi, enrichissement des 6 onglets et corrections

**Fichiers modifiés :** `CrcGestaForm.vue`, les 6 onglets `gesta/*.vue`, `IdentiteObesiteTab.vue` (déjà nettoyé en Tâche 3 — retirer `:date-entree`), `CrcGestaForm.spec.ts` (nouveau).

### Étape 1 — Test rouge

Créer `src/components/patients/__tests__/CrcGestaForm.spec.ts` avec les mêmes mocks que `CrcDiabeteForm.spec.ts` (lignes 1-128) en remplaçant `exportCrcDiabetePdf` par `exportCrcGestaPdf`, en retirant les mocks `useCrhDiabeteCalculations` et `usePatients` (inutilisés par Gesta), puis :

```ts
describe('CRC Gesta — field meta et multi', () => {
  beforeEach(() => {
    mockIpcInvoke.mockReset()
    mockIpcInvoke.mockResolvedValue([])
  })

  function wrap(modelValue: Record<string, any> = {}) {
    return mount(CrcGestaForm, {
      props: { modelValue, readonly: false, contactId: '42', contactDisplay: 'Test Patient', documentId: 'doc-abc' },
      global: { stubs: EL_STUBS },
    })
  }

  it('trace meta.champs et expose fieldMeta', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    vm.formData.admission.serviceAccueil = 'Maternité'
    await nextTick()
    expect(vm.formData.meta.champs['admission.serviceAccueil']).toBeDefined()
    expect(vm.fieldMeta['admission.serviceAccueil']).toBe(
      vm.formData.meta.champs['admission.serviceAccueil'].updatedAt,
    )
  })

  it('rend le dialogue multi et couvre les 13 groupes', async () => {
    const wrapper = wrap()
    await flushPromises()
    const vm = wrapper.vm as any
    expect(Object.keys(vm.MULTI_GROUP_TITLES)).toHaveLength(13)
    await vm.openMultiHistory('equilibreGesta')
    expect(vm.multiHistoryTitle).toContain('Équilibre glycémique')
    expect(vm.multiHistoryDialogOpen).toBe(true)
    expect(vm.multiHistorySeries).toHaveLength(7)
  })

  it('utilise les codes CRC_GESTA, CRC_OBESITE, CRC_DIABETE', async () => {
    const wrapper = wrap()
    await flushPromises()
    expect((wrapper.vm as any).CRC_DOCUMENT_TYPE_CODES).toEqual(['CRC_GESTA', 'CRC_OBESITE', 'CRC_DIABETE'])
  })
})
```

```bash
npx vitest run src/components/patients/__tests__/CrcGestaForm.spec.ts 2>&1 | tail -40
```

### Étape 2 — `CrcGestaForm.vue` : suivi + multi

2.1 Imports :
- `import { ref, computed, watch, nextTick, onMounted, onUnmounted, provide } from 'vue'`
- `import { changedLeafPaths } from '@/utils/field-meta'` (après `formatMedecinName`)
- `import ParameterMultiHistoryDialog, { type MultiHistorySeries } from './ParameterMultiHistoryDialog.vue'`
- `import { fetchParameterHistory, fetchParametersHistory, type ParameterHistoryEntry } from '@/composables/useParameterHistory'`
- `import { getParameterMeta, getFieldValue, PARAMETER_GROUPS, type ParameterGroupKey } from '@/utils/parameter-history'`

2.2 Insérer le bloc **R1** après `const formData = ref<CrcGestaFormData>(createDefaultFormData())` (ligne 312). Le formulaire Gesta n'ayant pas de synchro allergies, armer directement à la fin du `onMounted` (après le `catch { /* silent */ }`, ligne 336).

2.3 Dans le template, juste après `<ParameterHistoryDialog … />` (lignes 245-251), ajouter :

```vue
    <ParameterMultiHistoryDialog
      v-model="multiHistoryDialogOpen"
      :title="multiHistoryTitle"
      :series="multiHistorySeries"
      :loading="multiHistoryLoading"
    />
```

2.4 Ajouter le bloc complet (à insérer après `openParameterHistory`, ligne 489) :

```ts
const MULTI_GROUP_TITLES: Record<ParameterGroupKey, string> = {
  vitals: 'Vitaux',
  glasgow: 'Glasgow',
  douleur: 'Douleur',
  ficheTabac: 'Tabac',
  ficheSubstance: 'Substance',
  traitementMeds: 'Traitement – Médicaments',
  traitementHabituel: 'Traitement habituel',
  surveillance: 'Surveillance glycémique',
  obesiteEvolution: 'Évolution pondérale',
  obesiteSuivi: 'Suivi obésité',
  equilibreGesta: 'Équilibre glycémique (grossesse)',
  insulinotherapieGesta: 'Insulinothérapie (grossesse)',
  conclusionGesta: 'Conclusion (grossesse)',
}

const multiHistoryDialogOpen = ref(false)
const multiHistoryTitle = ref('')
const multiHistorySeries = ref<MultiHistorySeries[]>([])
const multiHistoryLoading = ref(false)
let multiHistoryRequestId = 0

function extractUnit(label: string): string | undefined {
  const match = label.match(/\(([^)]+)\)\s*$/)
  return match ? match[1].trim() : undefined
}

async function openMultiHistory(group: string) {
  if (!(group in PARAMETER_GROUPS)) return
  const key = group as ParameterGroupKey
  const paths = PARAMETER_GROUPS[key]
  const requestId = ++multiHistoryRequestId
  multiHistoryTitle.value = `Historique CRC — ${MULTI_GROUP_TITLES[key]}`
  multiHistorySeries.value = []
  multiHistoryDialogOpen.value = true
  multiHistoryLoading.value = true
  try {
    const byPath = await fetchParametersHistory(activePatient.value?.id, CRC_DOCUMENT_TYPE_CODES, paths)
    if (requestId !== multiHistoryRequestId) return
    multiHistorySeries.value = paths.map((path) => {
      const meta = getParameterMeta(path)
      const label = meta?.label ?? path
      return {
        path,
        label,
        unit: extractUnit(label),
        entries: mergeWithCurrentEntries(path, byPath[path] ?? []),
      }
    })
  } catch {
    if (requestId !== multiHistoryRequestId) return
    multiHistoryDialogOpen.value = false
  } finally {
    if (requestId === multiHistoryRequestId) multiHistoryLoading.value = false
  }
}
```

`currentEntriesForPath` / `mergeWithCurrentEntries` existent déjà (lignes 491-520) et sont réutilisés tels quels. Le titre attendu par le test est `Historique CRC — Équilibre glycémique (grossesse)`, qui contient bien « Équilibre glycémique ».

2.5 Template — passage des props/écouteurs :

| Onglet | Ligne | Ajout |
|---|---|---|
| `IdentiteObesiteTab` | 47 | `:field-meta="fieldMeta"` (et `:date-entree` retiré) |
| `MotifDiagnosticGestaTab` | 65 | `:field-meta="fieldMeta"` |
| `MaterniteGestaTab` | 76 | `:field-meta="fieldMeta"` (garde `@open-history`) **+** `@open-multi-history="openMultiHistory"` |
| `EquilibreGlycemiqueGestaTab` | 90 | `:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"` |
| `EchoComplicationsGestaTab` | 102 | `:field-meta="fieldMeta"` |
| `PriseEnChargeGestaTab` | 114 | `:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"` |
| `ConclusionGestaTab` | 131 | `:field-meta="fieldMeta" @open-history="openParameterHistory" @open-multi-history="openMultiHistory"` |
| `ExamensComplementairesTab` | 143 | `:field-meta="fieldMeta"` |
| `OrdonnanceSortieTab` | 157 | `:field-meta="fieldMeta"` |

2.6 Garde-fou : même traitement que Tâche 3.3 dans `MaterniteGestaTab.vue` autour de `saveVitalEntry` (769), `editVitalEntry` (784), `deleteVitalEntry` (806) et de toute mutation de `bilan.vitalSignsHistory`.

### Étape 3 — Enrichissement des 6 onglets gesta

Appliquer **R2**, **R3**, **R4**, **R5** avec le tableau suivant :

| Onglet | Paths des encarts | Groupe multi | Déclencheur |
|---|---|---|---|
| `MotifDiagnosticGestaTab.vue` | `motifConsultation.typeConsultation`, `.plaintes`, `diagnosticDiabete.dateDiagnostic`, `.termeSaDiagnostic`, `.termeJoursDiagnostic`, `.modeDiagnostic`, `.glycemieJeun`, `.glycemiePost1h`, `.glycemiePost2h`, `.diagnosticRetenu` | — | — |
| `MaterniteGestaTab.vue` | `donneesMaternelles.pregestationnels.gestite`, `.parite`, `.cesarienne`, `.fausseCouche`, `.ddr`, `.dpa`, `.poidsPregestationnel`, `.imc` (virtuel : key = `.poidsPregestationnel`), `bilanInitial.examenPhysique.termeSa`, `.termeJours`, `.poids`, `.taille`, `.taSystolique`, `.taDiastolique`, `.frequenceCardiaque`, `.saO2`, `.imc` (actuel), `.prisePoids` (virtuel : key = `.poids`), `donneesMaternelles.facteursRisque`, `.facteursRisqueAutres` | `vitals` | Bouton R5 dans `history-collapse__header` |
| `EquilibreGlycemiqueGestaTab.vue` | `equilibreGlycemique.autosurveillance`, `.lignes.gaj.resultat`, `.lignes.gaj.tendance`, `.lignes.pp1h.resultat`, `.lignes.pp1h.tendance`, `.lignes.pp2h.resultat`, `.lignes.pp2h.tendance`, `.hypoglycemies`, `.hyperglycemies`, `.hba1c`, `.equilibre`, `.observance` | `equilibreGesta` | Bouton R5 dans l'en-tête du premier encart |
| `EchoComplicationsGestaTab.vue` | `echoObstetricale.trimestre`, `.conclusion`, `complications.aucun`, `.signes`, `.autreDetail` | — | — |
| `PriseEnChargeGestaTab.vue` | `priseEnCharge.traitements`, `.autreDetail`, `priseEnCharge.insulines` (clé parent), `.protocole.variante`, `.protocole.insulatardMatin`, `.protocole.insulatardSoir`, `.protocole.lenteSoir`, `.protocole.dateRemise`, `.protocole.commentaires`, `examenCliniqueTexte` | `insulinotherapieGesta` | Bouton R5 dans l'encart protocole |
| `ConclusionGestaTab.vue` | `conclusion.syntheseClinique`, `.decision`, `.decisionAutre`, `.conseilsNutritionnels`, `.activitePhysique`, `.educationAutosurveillance`, `.commentaires`, `.prochainControle`, `.suiviPrevu`, `.suiviPrevuAutre` | `conclusionGesta` | Bouton R5 dans l'encart « Décision thérapeutique » |

### Étape 4 — Corrections ciblées

4.1 `MaterniteGestaTab.vue` ligne 183 : le bouton `termeJours` émet déjà `bilanInitial.examenPhysique.termeJours` ; il devient actif grâce au registre (Tâche 1). Ajouter un bouton équivalent pour `bilanInitial.examenPhysique.prisePoids` à côté de l'affichage « Prise de poids » du bloc `jourPreviewFields`.

4.2 `MaterniteGestaTab.vue` ligne 349 (bouton libellé « Voir historique IMC prégestationnel ») : remplacer

```vue
@click.stop="forwardHistory('bilanInitial.examenPhysique.imc')"
```

par

```vue
@click.stop="forwardHistory('donneesMaternelles.pregestationnels.imc')"
```

**Ne pas modifier** le bouton « IMC actuel » (ligne 368) qui pointe légitimement sur `bilanInitial.examenPhysique.imc`.

4.3 Ajouter les boutons d'horloge R4 pour `equilibreGlycemique.lignes.gaj.resultat`, `.pp1h.resultat`, `.pp2h.resultat`, `.hba1c`, `.hypoglycemies`, `.hyperglycemies`, `.equilibre`, `priseEnCharge.protocole.insulatardMatin/Soir`, `.lenteSoir`, `priseEnCharge.insulines.dose`, `conclusion.decision`, `bilanInitial.examenPhysique.termeJours`, `.prisePoids`, `donneesMaternelles.pregestationnels.imc`.

### Étape 5 — Tests verts

```bash
npx vitest run src/components/patients/__tests__/CrcGestaForm.spec.ts 2>&1 | tail -40
npx tsc --noEmit 2>&1 | tail -60
npx vue-tsc --noEmit 2>&1 | tail -60
npx eslint src/components/patients/CrcGestaForm.vue src/components/patients/gesta/ src/components/patients/__tests__/CrcGestaForm.spec.ts 2>&1 | tail -60
```

- [ ] Tâche 4 terminée

---

## Tâche 5 — Tests complets et vérification finale

**Fichiers ajoutés / modifiés :**
- `src/utils/__tests__/parameter-history.spec.ts` (nouveau : tests unitaires des extracteurs sans IPC)
- `src/components/common/__tests__/FormPreview.spec.ts` (ajout d'un test de non-régression)
- suite complète `npx vitest run`, `npx tsc --noEmit`, `npx vue-tsc --noEmit`, eslint, `graphify update .`

### Étape 1 — Test rouge : garde-fou `FormPreview`

Ajouter dans `src/components/common/__tests__/FormPreview.spec.ts`, juste après le test de la ligne 185 (« Non modifié ») :

```ts
  it('n’affiche aucune ligne méta pour un champ non suivi même avec un key', () => {
    const wrapper = mountPreview({
      fields: [{ label: 'Poids', value: 70, key: 'bilanInitial.examenPhysique.poids' }],
    })
    expect(wrapper.find('.form-preview__meta').exists()).toBe(true)
    expect(wrapper.find('.form-preview__updated').text()).toBe('')
    expect(wrapper.find('.form-preview__edit').exists()).toBe(true)
  })
```

Ce test verrouille le fait que `tracked: !!props.fieldMeta` est bien propagé : sans `tracked`, aucun texte ne doit apparaître à côté du crayon.

### Étape 2 — Nouveaux tests unitaires des extracteurs

Créer `src/utils/__tests__/parameter-history.spec.ts` :

```ts
import { describe, it, expect } from 'vitest'
import { PARAMETER_META, PARAMETER_GROUPS, formatValue, getFieldValue } from '../parameter-history'

const formData = {
  admission: { dateEntree: '2025-06-01' },
  bilanInitial: {
    examenPhysique: { taille: 175 },
    vitalSignsHistory: [
      { date: '2025-05-01T08:00:00.000Z', glycemieJeun: 1.0, glycemiePostPrandiale: 1.4, glycosurie: '+', glucosurie: '++', poids: 68, termeJours: 3 },
      { date: '2025-06-01T08:00:00.000Z', glycemieJeun: 1.1, glycemiePostPrandiale: 1.5, glycosurie: '++', glucosurie: '', poids: 70, termeJours: 5 },
    ],
  },
  donneesMaternelles: { pregnestationnels: { poidsPregestationnel: 60 } },
  evolutionPonderale: {
    lignes: [
      { date: '2025-05-01T08:00:00.000Z', poids: 92, imc: 31.2, tourTaille: 108 },
    ],
  },
  priseEnCharge: {
    insulines: [{ _key: 'i-1', insuline: 'Insulatard', dose: 10, horaire: 'matin' }],
    protocole: { insulatardMatin: 10, insulatardSoir: null, lenteSoir: 6 },
  },
  equilibreGlycemique: { hypoglycemies: true, hyperglycemies: false, hba1c: 6.1, equilibre: 'satisfaisant' },
  conclusion: { decision: 'surveillance' },
  suivi: { intensification: false, controlePonderal: 'en_cours' },
}

function extract(path: string) {
  const meta = PARAMETER_META[path]
  expect(meta, path).toBeDefined()
  return meta.extract!(formData as any)
}

describe('parameter-history — extracteurs du noyau', () => {
  it('distingue glycosurie (obésité) de glucosurie (CRH)', () => {
    expect(extract('bilanInitial.examenPhysique.glycosurie')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: '+' },
      { date: '2025-06-01T08:00:00.000Z', value: '++' },
    ])
  })

  it('calcule la prise de poids par mesure', () => {
    expect(extract('bilanInitial.examenPhysique.prisePoids')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: 8 },
      { date: '2025-06-01T08:00:00.000Z', value: 10 },
    ])
  })

  it('extrait termeJours en série', () => {
    expect(extract('bilanInitial.examenPhysique.termeJours').map((e: any) => e.value)).toEqual([3, 5])
  })

  it('extrait les lignes evolutionPonderale', () => {
    expect(extract('evolutionPonderale.lignes.poids')).toEqual([
      { date: '2025-05-01T08:00:00.000Z', value: 92 },
    ])
    expect(extract('evolutionPonderale.lignes.imc')[0].value).toBe(31.2)
    expect(extract('evolutionPonderale.lignes.tourTaille')[0].value).toBe(108)
  })

  it('formate les booléens du noyau', () => {
    expect(formatValue('equilibreGlycemique.hypoglycemies', true)).toBe('Oui')
    expect(formatValue('equilibreGlycemique.hyperglycemies', false)).toBe('Non')
    expect(formatValue('suivi.intensification', false)).toBe('Non')
  })

  it('résout les paths directs via getFieldValue', () => {
    expect(getFieldValue(formData, 'equilibreGlycemique.lignes.gaj.resultat')).toBeUndefined()
    expect(getFieldValue(formData, 'priseEnCharge.protocole.insulatardMatin')).toBe(10)
    expect(getFieldValue(formData, 'conclusion.decision')).toBe('surveillance')
  })

  it('ne mute jamais les groupes existants', () => {
    expect(PARAMETER_GROUPS.vitals).toHaveLength(13)
    expect(PARAMETER_GROUPS.vitals).toContain('bilanInitial.examenPhysique.imc')
  })
})
```

### Étape 3 — Calques de non-régression à recopier

Les blocs suivants doivent être présents (ils le sont déjà pour CRH et servent de modèle) :
- `CrhDiabeteForm.spec.ts:1033-1094` — 4 tests `field meta (dernière modification)`.
- `FormPreview.spec.ts:167-193` — « Modifié le » / « Non modifié » / masquage sans `key`.
- `useParameterHistory.spec.ts` — 64 tests existants + le bloc de la Tâche 1.
- `CrcDiabeteForm.spec.ts` — bloc de la Tâche 2.
- Nouveaux specs obésité/gesta des Tâches 3 et 4.

### Étape 4 — Vérification finale (commande unique)

```bash
cd /home/oumar-zenithblox/projects/clinique-diabete-endo
npx vitest run 2>&1 | tail -60
npx tsc --noEmit 2>&1 | tail -60
npx vue-tsc --noEmit 2>&1 | tail -60
npx eslint src/utils/parameter-history.ts src/utils/field-meta.ts src/types/crc-diabete.ts src/types/crc-obesite.ts src/types/crc-gesta.ts src/components/patients/CrhDiabeteForm.vue src/components/patients/CrcDiabeteForm.vue src/components/patients/CrcObesiteForm.vue src/components/patients/CrcGestaForm.vue src/components/patients/obesite/ src/components/patients/gesta/ src/components/common/FormPreview.vue 2>&1 | tail -80
graphify update .
```

Résultat attendu : **0 test échouant** sur toute la suite, **0 erreur TS / vue-tsc**, **0 erreur eslint** sur tous les fichiers touchés, graphe mis à jour. Aucune commande `git add` / `git commit`.

- [ ] Tâche 5 terminée

---

## Définition de terminé

- [ ] `meta: CrcFormMeta` présent dans les 3 types CRC avec default `{ champs: {} }`.
- [ ] Les 23 paths du noyau enregistrés dans `PARAMETER_META` ; les 5 groupes ajoutés ; les 4 `MULTI_GROUP_TITLES` complets (13 clés).
- [ ] Les 3 formulaires CRC ont `takeDataSnapshot` / `fieldMeta` / watch / `trackingArmed` / `vitalSyncInProgress` et transmettent `:field-meta` à tous les onglets compatibles.
- [ ] La section Identité et ses computeds orphelins supprimés ; la prop `dateEntree` retirée de `IdentiteObesiteTab` et des 2 appelants.
- [ ] Tous les encarts `FormPreview` des 15 onglets spécifiques portent `key` + `updatedAt: metaFor(key)` + `tracked: !!props.fieldMeta`.
- [ ] Gesta dispose de `openMultiHistory`, du dialogue multi et des 4 déclencheurs de groupes.
- [ ] Les 4 boutons no-op (`glycemieJeun`, `glycemiePostPrandiale`, `glycosurie`, `termeJours`) affichent un historique ; le bouton IMC prégestationnel pointe sur la clé virtuelle correcte.
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npx vue-tsc --noEmit`, eslint et `graphify update .` tous verts.
