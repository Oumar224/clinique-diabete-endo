<template>
  <div class="users cde">
    <header class="cde-page-head">
      <div>
        <h1 class="cde-page-title">
          Utilisateurs
        </h1>
      </div>
      <div class="cde-head-actions">
        <el-button type="primary" :icon="Plus" @click="userFormRef?.open()">
          Nouvel utilisateur
        </el-button>
      </div>
    </header>

    <div class="cde-toolbar">
      <div class="cde-filters">
        <div class="cde-filter cde-toolbar__search">
          <span class="cde-filter__label">Recherche</span>
          <el-input
            v-model="searchText"
            placeholder="Rechercher..."
            clearable
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </div>
      </div>
      <div class="cde-toolbar__actions">
        <el-dropdown @command="handleExport">
          <el-button :loading="exportingPdf || exportingExcel">
            Exporter
            <el-icon class="el-icon--right"><ArrowDown /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="list-pdf" :disabled="exportingPdf">
                <el-icon><Document /></el-icon> Liste des utilisateurs (PDF)
              </el-dropdown-item>
              <el-dropdown-item command="list-excel" :disabled="exportingExcel">
                <el-icon><Document /></el-icon> Liste des utilisateurs (Excel)
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <el-button @click="handlePrint">
          <el-icon><Printer /></el-icon> Imprimer
        </el-button>
      </div>
    </div>

    <user-form
      title="Nouvel utilisateur"
      ref="userFormRef"
      @submit-action="createUser"
    />
    <user-form
      title="Modifier l'utilisateur"
      ref="editUserFormRef"
      @submit-action="updateUser"
    />
    <user-detail-dialog ref="userDetailDialogRef" />

    <div class="cde-table-card">
    <el-table
      :data="filteredList"
      style="width: 100%"
      v-loading="loading"
      @row-click="viewUser"
      size="small"
    >
      <el-table-column label="Photo + Nom" width="220">
        <template #default="{ row }">
          <div class="user-name-cell">
            <el-avatar :size="24" :src="row.photo || undefined">
              {{ (row.prenom?.[0] || '').toUpperCase() }}
            </el-avatar>
            <span>{{ getUserDisplayName(row) }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="Fonction" width="140">
        <template #default="{ row }">
          {{ getFonctionName(row.fonction_id) || roleLabel(row.role || '') }}
        </template>
      </el-table-column>
      <el-table-column prop="email" label="Email" />
      <el-table-column label="Téléphone" width="150">
        <template #default="{ row }">
          {{ row.telephone ? (row.telephone_country_code || '') + ' ' + row.telephone : '—' }}
        </template>
      </el-table-column>
      <el-table-column label="Spécialités" width="180">
        <template #default="{ row }">
          <div class="specialties-cell">
            <span
              v-for="spec in (row.specialties || []).slice(0, 2)"
              :key="spec.id"
              class="cde-badge cde-badge--muted"
            >
              {{ spec.name }}
            </span>
            <span
              v-if="(row.specialties?.length || 0) > 2"
              class="cde-badge cde-badge--muted"
            >
              +{{ (row.specialties?.length || 0) - 2 }}
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="Contrat" width="140">
        <template #default="{ row }">
          <div class="contract-cell">
            <span v-if="row.type_contrat" class="cde-badge cde-badge--muted">
              {{ row.type_contrat }}
            </span>
            <span
              v-if="row.statut_contrat"
              class="cde-badge"
              :class="row.statut_contrat === 'Actif' ? 'cde-badge--success' : row.statut_contrat === 'Expiré' ? 'cde-badge--danger' : 'cde-badge--warning'"
            >
              {{ row.statut_contrat }}
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="Statut" width="100">
        <template #default="{ row }">
          <span v-if="row.is_validated" class="cde-badge cde-badge--success">Actif</span>
          <span v-else class="cde-badge cde-badge--warning">En attente</span>
        </template>
      </el-table-column>
      <el-table-column label="Actions" width="120" align="center">
        <template #default="{ row }">
          <el-button text type="primary" :icon="Edit" size="small" aria-label="Modifier l'utilisateur" @click.stop="editUser(row)" />
          <el-button
            text
            type="danger"
            :icon="Delete"
            size="small"
            aria-label="Supprimer l'utilisateur"
            @click.stop="deleteUser(row.id!)"
          />
        </template>
      </el-table-column>
      <template #empty>
        <div class="cde-empty">
          Aucun utilisateur.
        </div>
      </template>
    </el-table>
    </div>

    <div class="cde-footer">
      <span class="cde-muted">{{ filteredUsers.length }} utilisateur(s)</span>
      <el-pagination
        @current-change="(v:number)=>paginator.currPage=v"
        :current-page="paginator.currPage"
        background
        layout="prev, pager, next"
        :page-size="paginator.pageSize"
        :total="filteredUsers.length"
      />
    </div>

    <UserPrintDialog v-model="printDialogVisible" :users="filteredUsers" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { clampPage, paginate } from '@/utils/pagination'
import { Plus, Edit, Delete, Search, ArrowDown, Document, Printer } from '@element-plus/icons-vue'
import { useUsers, roleLabel, getUserDisplayName } from '@/composables/useUsers'
import type { UserDto } from '@/composables/useUsers'
import { useSpecialties } from '@/composables/useSpecialties'
import { useFonctions } from '@/composables/useFonctions'
import UserForm from '@/components/users/UserForm.vue'
import UserDetailDialog from '@/components/users/UserDetailDialog.vue'
import UserPrintDialog from '@/components/users/UserPrintDialog.vue'
import { useExport } from '@/composables/useExport'

const { users, userFormRef, editUserFormRef, loadUsers, createUser, updateUser, deleteUser } = useUsers()
const { exportingPdf, exportingExcel, exportUsersListPdf, exportUsersListExcel } = useExport()
const printDialogVisible = ref(false)

const { fetchSpecialties } = useSpecialties()
const { fonctions, fetchFonctions } = useFonctions()
fetchFonctions(true)

function getFonctionName(fonctionId?: number | null): string {
  if (!fonctionId) return ''
  const f = fonctions.value.find(f => f.id === fonctionId)
  return f?.name || ''
}
const loading = ref(true)
const userDetailDialogRef = ref()
const searchText = ref('')

const paginator = reactive({ currPage: 1, pageSize: 7 })

const filteredUsers = computed(() => {
  return (
    users.value?.filter((item: UserDto) =>
      Object.keys(item).some((key) =>
        String((item as any)[key])?.toLowerCase().includes(searchText.value.toLowerCase()),
      ),
    ) || []
  )
})

const filteredList = computed(() =>
  paginate(filteredUsers.value, paginator.currPage, paginator.pageSize),
)

watch(searchText, () => {
  paginator.currPage = 1
})

watch(() => paginator.pageSize, () => {
  paginator.currPage = 1
})

watch([() => filteredUsers.value.length, () => paginator.pageSize], () => {
  const nextPage = clampPage(paginator.currPage, filteredUsers.value.length, paginator.pageSize)
  if (nextPage !== paginator.currPage) paginator.currPage = nextPage
})

async function handleExport(command: string) {
  if (command === 'list-pdf') await exportUsersListPdf()
  else if (command === 'list-excel') await exportUsersListExcel()
}

function handlePrint() {
  printDialogVisible.value = true
}

function viewUser(user: UserDto) {
  userDetailDialogRef.value?.open(user)
}

function editUser(user: UserDto) {
  editUserFormRef.value?.open(user)
}

onMounted(async () => {
  try {
    await Promise.all([loadUsers(), fetchSpecialties()])
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.users {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.user-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.specialties-cell {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}


.contract-cell {
  display: flex;
  gap: 4px;
  align-items: center;
}
</style>
