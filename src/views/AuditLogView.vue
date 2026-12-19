<template>
  <div class="audit-log cde">
    <header class="cde-page-head">
      <div>
        <h1 class="cde-page-title">Journal d'activité</h1>
      </div>
      <div class="cde-head-actions">
        <el-dropdown :disabled="exporting" @command="onExportCommand">
          <el-button :loading="exporting">
            Exporter
            <el-icon class="el-icon--right"><ArrowDown /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="csv">Exporter en CSV</el-dropdown-item>
              <el-dropdown-item command="xlsx">Exporter en Excel</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <el-button @click="openPurgeDialog">
          <el-icon><Setting /></el-icon> Rétention & purge
        </el-button>
      </div>
    </header>

    <div v-if="error" class="audit-log__error" role="alert">
      {{ error }}
    </div>
    <div v-if="deletionNotice" class="audit-log__notice" role="status">
      {{ deletionNotice }}
      <button type="button" class="audit-log__notice-close" aria-label="Fermer" @click="deletionNotice = null">×</button>
    </div>

    <AuditLogFilters
      :model-value="filters"
      :loading="loading"
      @update:model-value="filters = $event"
      @change="applyFilters"
    />

    <div class="cde-table-card">
      <el-table
        :data="items"
        style="width: 100%"
        v-loading="loading"
        size="small"
        @row-click="onRowClick"
      >
        <el-table-column label="Date" width="170">
          <template #default="{ row }">{{ formatTimestamp(row.timestamp) }}</template>
        </el-table-column>
        <el-table-column label="Utilisateur" min-width="180">
          <template #default="{ row }">
            <div class="audit-log__user">
              <span>{{ auditUserLabel(row) }}</span>
              <span v-if="row.userRole" class="cde-badge cde-badge--muted">{{ row.userRole }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="Modèle / ID" min-width="150">
          <template #default="{ row }">
            {{ row.model || '—' }} <span class="audit-log__muted">/ {{ row.resId ?? '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Méthode" width="100">
          <template #default="{ row }">
            <span v-if="row.method" class="cde-badge" :class="`cde-badge--${auditMethodType(row.method)}`">
              {{ row.method }}
            </span>
            <span v-else class="audit-log__muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="Statut" width="110">
          <template #default="{ row }">
            <span class="cde-badge" :class="`cde-badge--${auditStatusType(row.status)}`">
              {{ row.status || '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="Durée" width="90" align="right">
          <template #default="{ row }">{{ formatDuration(row.durationMs) }}</template>
        </el-table-column>
        <template #empty>
          <div class="cde-empty">Aucune activité enregistrée.</div>
        </template>
      </el-table>
    </div>

    <div class="cde-footer">
      <span class="cde-muted">{{ total }} entrée(s)</span>
      <el-pagination
        background
        layout="prev, pager, next, total"
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        @current-change="onPageChange"
      />
    </div>

    <AuditLogDetailDialog
      v-model="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      :error="detailError"
    />

    <AuditLogPurgeDialog
      v-model="purgeVisible"
      :retention-days="retention"
      :saving="retentionLoading"
      :purging="purging"
      @save-retention="onSaveRetention"
      @purge="onPurge"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ArrowDown, Setting } from '@element-plus/icons-vue'
import AuditLogFilters from '@/components/audit/AuditLogFilters.vue'
import AuditLogDetailDialog from '@/components/audit/AuditLogDetailDialog.vue'
import AuditLogPurgeDialog from '@/components/audit/AuditLogPurgeDialog.vue'
import {
  auditMethodType,
  auditStatusType,
  auditUserLabel,
  formatDuration,
  formatTimestamp,
  useAuditLog,
  type AuditLogDTO,
  type AuditLogExportFormat,
  type AuditLogFilters as AuditFilters,
} from '@/composables/useAuditLog'

const {
  items,
  total,
  page,
  pageSize,
  loading,
  error,
  detail,
  detailLoading,
  detailError,
  exporting,
  retention,
  retentionLoading,
  purging,
  fetchLogs,
  fetchDetail,
  exportLogs,
  fetchRetention,
  setRetention,
  purge,
} = useAuditLog()

const filters = ref<AuditFilters>({})
const appliedFilters = reactive<AuditFilters>({})
const detailVisible = ref(false)
const purgeVisible = ref(false)
const deletionNotice = ref<string | null>(null)

function applyFilters(next: AuditFilters): void {
  Object.assign(appliedFilters, next)
  page.value = 1
  deletionNotice.value = null
  void fetchLogs({ ...appliedFilters, page: 1, pageSize: pageSize.value })
}

function onPageChange(nextPage: number): void {
  page.value = nextPage
  void fetchLogs({ ...appliedFilters, page: nextPage, pageSize: pageSize.value })
}

async function onRowClick(row: AuditLogDTO): Promise<void> {
  detailVisible.value = true
  await fetchDetail(row.id)
}

async function onExportCommand(format: AuditLogExportFormat): Promise<void> {
  await exportLogs(format, { ...appliedFilters })
}

function openPurgeDialog(): void {
  purgeVisible.value = true
}

async function onSaveRetention(days: number): Promise<void> {
  await setRetention(days)
}

async function onPurge(payload: { before?: string }): Promise<void> {
  const deleted = await purge(payload.before ?? null)
  if (deleted == null) return
  deletionNotice.value = `${deleted} entrée(s) supprimée(s)`
  purgeVisible.value = false
  await fetchLogs({ ...appliedFilters, page: page.value, pageSize: pageSize.value })
}

onMounted(async () => {
  await Promise.all([
    fetchLogs({ page: 1, pageSize: pageSize.value }),
    fetchRetention(),
  ])
})
</script>

<style scoped>
.audit-log {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.audit-log__error {
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb, var(--cde-danger) 22%, transparent);
  border-radius: 4px;
  background: var(--cde-danger-tint);
  color: var(--cde-danger);
  font-size: 12px;
}

.audit-log__notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb, var(--cde-success, #27ae60) 28%, transparent);
  border-radius: 4px;
  background: var(--cde-success-tint, #eff9f1);
  color: var(--cde-success, #1e8449);
  font-size: 12px;
}

.audit-log__notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.audit-log__user {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.audit-log__muted {
  color: var(--cde-muted);
}
</style>
