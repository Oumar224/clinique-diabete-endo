<template>
  <div class="indicateurs-mensuels cde">
    <header class="cde-page-head im-head">
      <div class="ia-head__text">
        <h1 class="cde-page-title">
          Indicateurs mensuels
        </h1>
        <p class="im-subtitle">
          Détail calculé par mois pour une année (lecture seule).
        </p>
      </div>

      <div class="cde-head-actions im-actions">
        <span class="cde-field-label">Année</span>
        <el-date-picker
          v-model="selectedYear"
          class="im-year-picker"
          data-test="year-picker"
          type="year"
          value-format="YYYY"
          :clearable="false"
          placeholder="Année"
          aria-label="Année du détail mensuel"
        />
        <el-button
          data-test="refresh"
          size="small"
          :loading="loading"
          @click="load"
        >
          Actualiser
        </el-button>
        <el-button
          data-test="export-excel"
          size="small"
          :loading="exportingIndicateurs"
          @click="onExportExcel"
        >
          Exporter Excel
        </el-button>
        <el-button
          data-test="export-pdf"
          size="small"
          type="primary"
          :loading="exportingIndicateursPdf"
          @click="onExportPdf"
        >
          Rapport PDF
        </el-button>
        <el-button
          data-test="print"
          size="small"
          @click="onPrint"
        >
          Imprimer
        </el-button>
      </div>
    </header>

    <div
      v-if="error"
      class="im-error"
      role="alert"
    >
      <span>{{ error }}</span>
      <button
        type="button"
        class="im-error__retry"
        @click="load"
      >
        Réessayer
      </button>
    </div>

    <div
      class="im-status"
      role="status"
      aria-live="polite"
    >
      <p
        v-if="loading"
        class="im-status__note"
      >
        Chargement du détail mensuel…
      </p>
      <p
        v-else-if="!error && !data"
        class="im-status__note im-status__note--empty"
      >
        Aucune donnée pour cette année.
      </p>
      <p
        v-else-if="!error && data"
        class="im-status__meta"
      >
        Année {{ data.annee }} · {{ data.lignes.length }} indicateur{{ data.lignes.length > 1 ? 's' : '' }}
      </p>
    </div>

    <div class="cde-table-card im-card">
      <div
        class="im-scroll"
        role="region"
        aria-label="Détail mensuel des indicateurs"
        tabindex="0"
      >
        <table class="im-table">
          <thead>
            <tr>
              <th scope="col" class="im-th im-th--metric">
                Indicateur
              </th>
              <th
                v-for="month in MONTH_LABELS"
                :key="month"
                scope="col"
                class="im-th"
              >
                {{ month.slice(0, 4) }}.
              </th>
              <th scope="col" class="im-th im-th--total">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.metric"
              :data-metric="row.metric"
            >
              <th scope="row" class="im-td im-td--metric">
                {{ labelFor(row.metric) }}
              </th>
              <td
                v-for="(value, index) in row.mois"
                :key="index"
                class="im-td im-td--value"
              >
                {{ formatValue(value) }}
              </td>
              <td class="im-td im-td--total">
                {{ formatValue(row.total) }}
              </td>
            </tr>
            <tr v-if="rows.length === 0 && !loading" class="im-empty-row">
              <td :colspan="MONTH_LABELS.length + 2" class="im-td im-empty-cell">
                Aucune activité calculée pour cette année.
              </td>
            </tr>
          </tbody>
          <tfoot v-if="data">
            <tr class="im-total-row">
              <th scope="row" class="im-td im-td--metric">
                Total mensuel
              </th>
              <td
                v-for="(value, index) in data.totaux_mois"
                :key="`total-${index}`"
                class="im-td im-td--value"
              >
                {{ formatValue(value) }}
              </td>
              <td class="im-td im-td--total">
                {{ formatValue(data.total) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { METRIC_META, MONTH_LABELS, type ActivityKey, type IndicateursMensuelLigne } from '@/types/indicateurs'
import { useIndicateursAnnuels } from '@/composables/useIndicateursAnnuels'
import { useExport } from '@/composables/useExport'

const CURRENT_YEAR = new Date().getFullYear()

const { mensuels, mensuelLoading, mensuelErrors, fetchMensuel } = useIndicateursAnnuels()
const { exportingIndicateurs, exportingIndicateursPdf, exportIndicateursExcel, exportIndicateursPdf } = useExport()

const selectedYear = ref(String(CURRENT_YEAR))
const year = computed<number>(() => Number(selectedYear.value) || CURRENT_YEAR)
const data = computed(() => mensuels.value[year.value] ?? null)
const loading = computed(() => Boolean(mensuelLoading.value[year.value]))
const error = computed<string | null>(() => mensuelErrors.value[year.value] ?? null)

const NOT_IN_MONTHLY = new Set<string>(['suivi_diabete_endocrino', 'total_activites', 'moyenne_activites'])

const rows = computed<IndicateursMensuelLigne[]>(() => {
  const current = data.value
  if (!current) return []
  return [...current.lignes]
    .filter(row => !NOT_IN_MONTHLY.has(row.metric))
    .sort((a, b) => metricOrder(a.metric) - metricOrder(b.metric))
})

function metricOrder(key: string): number {
  const order = ['soins_ambulatoires', 'nouveaux_cas_diabete', 'nouveaux_cas_thyroide_endocrino', 'nouveaux_venus_diabete', 'bilan_labo', 'hospitalisation_jour', 'hospitalisation_complete', 'autres_nouveaux_cas', 'ecg', 'hopital_de_jour']
  const idx = order.indexOf(key)
  return idx >= 0 ? idx : Number.MAX_SAFE_INTEGER
}

function labelFor(metric: ActivityKey): string {
  return METRIC_META[metric]?.label ?? metric
}

function formatValue(value: number | null | undefined): string {
  if (value == null) return '—'
  return Math.round(value).toLocaleString('fr-FR')
}

async function load(): Promise<void> {
  await fetchMensuel(year.value)
}

async function onExportExcel(): Promise<void> {
  await exportIndicateursExcel({ fromYear: year.value, toYear: year.value })
}

async function onExportPdf(): Promise<void> {
  await exportIndicateursPdf({ fromYear: year.value, toYear: year.value, annee: year.value })
}

function onPrint(): void {
  window.print()
}

watch(year, () => { void load() })
onMounted(load)
</script>

<style scoped>
.indicateurs-mensuels {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.im-head {
  flex-wrap: wrap;
  gap: 12px;
}

.im-subtitle {
  margin: 2px 0 0;
  color: var(--cde-muted);
  font-size: 12px;
}

.im-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.im-year-picker {
  width: 110px;
}

.im-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--cde-danger) 22%, transparent);
  border-radius: 4px;
  background: var(--cde-danger-tint);
  color: var(--cde-danger);
  font-size: 12px;
}

.im-error__retry {
  border: 0;
  background: transparent;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
  font-size: 12px;
}

.im-status__note {
  margin: 0;
  color: var(--cde-muted);
  font-size: 12px;
}

.im-status__meta {
  margin: 0;
  color: var(--cde-muted);
  font-size: 12px;
}

.im-card {
  overflow: hidden;
}

.im-scroll {
  overflow-x: auto;
}

.im-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  min-width: 980px;
}

.im-th,
.im-td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--cde-border-soft);
  text-align: right;
  white-space: nowrap;
}

.im-th {
  background: var(--cde-header-bg);
  color: var(--cde-header-text);
  font-weight: 600;
  font-size: 11px;
  position: sticky;
  top: 0;
}

.im-th--metric,
.im-td--metric {
  text-align: left;
  position: sticky;
  left: 0;
  background: var(--cde-surface);
  z-index: 1;
  min-width: 190px;
  white-space: normal;
}

.im-th--metric {
  background: var(--cde-header-bg);
}

.im-td--total,
.im-th--total {
  font-weight: 700;
  background: color-mix(in srgb, var(--cde-surface) 88%, var(--cde-primary, #1a3c6e) 12%);
}

.im-total-row .im-td {
  font-weight: 700;
  background: color-mix(in srgb, var(--cde-surface) 85%, var(--cde-primary, #1a3c6e) 15%);
}

.im-empty-cell {
  text-align: center;
  color: var(--cde-muted);
  padding: 20px 8px;
}

@media print {
  .im-head :deep(.cde-head-actions),
  .im-actions {
    display: none !important;
  }

  .im-scroll {
    overflow: visible;
  }

  .im-table {
    min-width: 0;
    font-size: 9px;
  }
}
</style>
