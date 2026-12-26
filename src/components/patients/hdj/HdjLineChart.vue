<template>
  <div class="hdj-chart">
    <div class="hdj-chart__title">{{ chart.title }}</div>
    <svg v-if="hasData" :viewBox="viewBox" class="hdj-chart__svg" role="img">
      <line v-for="line in gridLines" :key="line.key" :x1="P" :x2="W - P" :y1="line.y" :y2="line.y" stroke="#e2e8f0" stroke-width="1" />
      <text v-for="tick in yTicks" :key="tick.key" :x="4" :y="tick.y + 4" font-size="10" fill="#64748b">{{ tick.label }}</text>
      <g v-for="(s, si) in chart.series" :key="si">
        <polyline :points="pointsOf(s)" fill="none" :stroke="s.color" stroke-width="2" />
        <circle v-for="(dot, di) in dotsOf(s)" :key="di" :cx="dot.x" :cy="dot.y" r="2.5" :fill="s.color" />
      </g>
      <text v-for="label in xLabels" :key="label.key" :x="label.x" :y="H - 6" font-size="9" fill="#64748b" text-anchor="middle">{{ label.text }}</text>
    </svg>
    <div v-else class="hdj-chart__empty">Aucune donnée à tracer</div>
    <div class="hdj-chart__legend">
      <span v-for="s in chart.series" :key="s.name" class="hdj-chart__legend-item">
        <i :style="{ background: s.color }" />{{ s.name }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { HdjChartData, HdjChartSeries } from '@/utils/hdj'

const props = defineProps<{ chart: HdjChartData }>()

const W = 620
const H = 170
const P = 34

const numericValues = computed<number[]>(() => {
  const values: number[] = []
  for (const series of props.chart?.series ?? []) {
    for (const value of series.values ?? []) {
      if (typeof value === 'number' && Number.isFinite(value)) values.push(value)
    }
  }
  return values
})

const hasData = computed(() => numericValues.value.length > 0)
const minValue = computed(() => Math.min(...numericValues.value))
const maxValue = computed(() => Math.max(...numericValues.value))
const span = computed(() => {
  const diff = maxValue.value - minValue.value
  return diff > 0 ? diff : 1
})
const labelCount = computed(() => props.chart?.labels?.length ?? 0)
const viewBox = computed(() => '0 0 ' + W + ' ' + H)

function xAt(index: number): number {
  const n = Math.max(1, labelCount.value)
  if (n === 1) return W / 2
  return P + (index * (W - 2 * P)) / (n - 1)
}
function yAt(value: number): number {
  return H - P - ((value - minValue.value) / span.value) * (H - 2 * P)
}
function pointsOf(series: HdjChartSeries): string {
  return (series.values ?? [])
    .map((value, index) => (typeof value === 'number' && Number.isFinite(value) ? xAt(index) + ',' + yAt(value) : null))
    .filter(Boolean)
    .join(' ')
}
function dotsOf(series: HdjChartSeries): Array<{ x: number; y: number }> {
  return (series.values ?? [])
    .map((value, index) => (typeof value === 'number' && Number.isFinite(value) ? { x: xAt(index), y: yAt(value) } : null))
    .filter((p): p is { x: number; y: number } => p !== null)
}
const gridLines = computed(() => [0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => ({
  key: idx,
  y: P + ratio * (H - 2 * P),
})))
const yTicks = computed(() => [0, 0.5, 1].map((ratio, idx) => ({
  key: idx,
  y: P + ratio * (H - 2 * P),
  label: String(Math.round((maxValue.value - ratio * span.value) * 100) / 100),
})))
const xLabels = computed(() => {
  const labels = props.chart?.labels ?? []
  if (labels.length === 0) return []
  const step = Math.max(1, Math.ceil(labels.length / 6))
  const out: Array<{ key: number; x: number; text: string }> = []
  for (let i = 0; i < labels.length; i += step) {
    out.push({ key: i, x: xAt(i), text: String(labels[i] ?? '').slice(0, 10) })
  }
  return out
})
</script>

<style scoped>
.hdj-chart { border: 1px solid #dbe4ee; border-radius: 8px; padding: 10px 12px; background: #fff; }
.hdj-chart__title { font-size: 13px; font-weight: 600; color: #1e293b; margin-bottom: 4px; }
.hdj-chart__svg { width: 100%; height: auto; display: block; }
.hdj-chart__empty { font-size: 12px; color: #64748b; padding: 10px 0; }
.hdj-chart__legend { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px; font-size: 11px; color: #475569; }
.hdj-chart__legend-item { display: inline-flex; align-items: center; gap: 5px; }
.hdj-chart__legend-item i { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
</style>

