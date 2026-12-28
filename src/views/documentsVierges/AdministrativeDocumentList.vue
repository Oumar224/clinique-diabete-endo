<template>
  <div class="cde-admin-doc-list">
    <div class="cde-table-card cde-admin-doc-list__table-card">
      <el-table
        :data="paginatedDocuments"
        class="cde-admin-doc-list__table"
        style="width:100%"
        size="small"
        highlight-current-row
        v-loading="loading"
        element-loading-text="Chargement des documents..."
      >
        <el-table-column label="N°" prop="documentNumber" width="128" show-overflow-tooltip>
          <template #default="{ row }">{{ row.documentNumber }}</template>
        </el-table-column>
        <el-table-column label="Objet" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="cde-admin-doc-list__subject">{{ row.subject }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Type" width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.typeLabel || '—' }}</template>
        </el-table-column>
        <el-table-column label="Statut" width="100" align="center">
          <template #default="{ row }">
            <span
              class="cde-badge"
              :class="row.status === 'signed' ? 'cde-badge--success' : 'cde-badge--warning'"
            >
              {{ row.status === 'signed' ? 'Signé' : 'Brouillon' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="Date" width="150">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="Actions" min-width="320" align="center">
          <template #default="{ row }">
            <div class="cde-admin-doc-list__actions">
              <el-button size="small" text type="primary" @click="emit('open', row)">Ouvrir</el-button>
              <el-button size="small" text @click="emit('preview', row)">Aperçu PDF</el-button>
              <el-button size="small" text @click="emit('download', row)">Télécharger PDF</el-button>
              <el-button
                v-if="row.status !== 'signed'"
                size="small"
                text
                type="success"
                @click="emit('sign', row)"
              >
                Signer
              </el-button>
              <el-button
                v-if="row.status !== 'signed'"
                size="small"
                text
                type="danger"
                @click="emit('delete', row)"
              >
                Supprimer
              </el-button>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <div class="cde-admin-doc-list__empty">Aucun document vierge pour le moment.</div>
        </template>
      </el-table>
    </div>

    <div class="cde-footer">
      <span class="cde-muted">{{ documents.length }} document(s)</span>
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        layout="sizes, prev, pager, next"
        :page-sizes="pageSizes"
        :total="total"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import type { AdministrativeDocumentDTO } from '@/composables/useAdministrativeDocuments'
import { useTablePagination } from '@/composables/useTablePagination'

const props = withDefaults(defineProps<{
  documents: AdministrativeDocumentDTO[]
  loading?: boolean
}>(), {
  loading: false,
})

const {
  page,
  pageSize,
  pageSizes,
  total,
  paginated: paginatedDocuments,
  resetPage,
} = useTablePagination(() => props.documents)

watch(() => props.documents, resetPage)

const emit = defineEmits<{
  open: [doc: AdministrativeDocumentDTO]
  preview: [doc: AdministrativeDocumentDTO]
  download: [doc: AdministrativeDocumentDTO]
  sign: [doc: AdministrativeDocumentDTO]
  delete: [doc: AdministrativeDocumentDTO]
}>()

function formatDate(dateStr: string): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
</script>

<style scoped>
.cde-admin-doc-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.cde-admin-doc-list__table-card {
  min-width: 0;
}

.cde-admin-doc-list__subject {
  font-weight: 600;
  color: var(--cde-text);
}

.cde-admin-doc-list__actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex-wrap: wrap;
}

.cde-admin-doc-list__empty {
  width: 100%;
  padding: 0 10px;
  font-size: 12px;
  line-height: 40px;
  color: var(--cde-muted);
  text-align: left;
}
</style>
