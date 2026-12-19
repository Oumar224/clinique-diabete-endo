<template>
  <section class="cde-toolbar audit-filters" aria-label="Filtres du journal d'activité">
    <div class="cde-filters">
      <div class="cde-filter audit-filters__field">
        <span class="cde-filter__label">Utilisateur</span>
        <el-select
          v-model="local.userId"
          clearable
          filterable
          placeholder="Tous les utilisateurs"
          @change="emitChange"
        >
          <el-option
            v-for="option in userOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </div>

      <div class="cde-filter audit-filters__field">
        <span class="cde-filter__label">Objet concerné</span>
        <el-select
          v-model="local.model"
          clearable
          filterable
          placeholder="Tous les objets"
          @change="emitChange"
        >
          <el-option
            v-for="option in MODEL_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </div>

      <div class="cde-filter audit-filters__field">
        <span class="cde-filter__label">Type d'action</span>
        <el-select
          v-model="local.method"
          clearable
          placeholder="Toutes"
          @change="emitChange"
        >
          <el-option
            v-for="option in METHOD_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </div>

      <div class="cde-filter audit-filters__field">
        <span class="cde-filter__label">Statut</span>
        <el-select
          v-model="local.status"
          clearable
          placeholder="Tous"
          @change="emitChange"
        >
          <el-option
            v-for="option in STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </div>

      <div class="cde-filter audit-filters__field audit-filters__period">
        <span class="cde-filter__label">Période</span>
        <div class="audit-filters__range">
          <el-date-picker
            v-model="local.from"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="Du"
            :clearable="true"
            @change="emitChange"
          />
          <span aria-hidden="true">→</span>
          <el-date-picker
            v-model="local.to"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="Au"
            :clearable="true"
            @change="emitChange"
          />
        </div>
      </div>

      <div class="cde-filter audit-filters__field audit-filters__search">
        <span class="cde-filter__label">Recherche</span>
        <el-input
          v-model="local.search"
          clearable
          placeholder="Rechercher un utilisateur, une action, un objet…"
          @change="emitChange"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
      </div>
    </div>

    <div class="cde-toolbar__actions audit-filters__actions">
      <el-button size="small" @click="reset">Réinitialiser</el-button>
      <el-button size="small" type="primary" :loading="loading" @click="emitChange">
        Filtrer
      </el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { ipcInvoke } from '@/utils/ipc'
import {
  AUDIT_METHOD_FILTER_OPTIONS,
  AUDIT_MODEL_FILTER_OPTIONS,
  AUDIT_STATUS_FILTER_OPTIONS,
  type AuditLogFilters,
} from '@/composables/useAuditLog'

const props = defineProps<{
  modelValue?: AuditLogFilters
  loading?: boolean
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: AuditLogFilters): void
  (event: 'change', value: AuditLogFilters): void
  (event: 'reset'): void
}>()

const MODEL_OPTIONS = AUDIT_MODEL_FILTER_OPTIONS
const METHOD_OPTIONS = AUDIT_METHOD_FILTER_OPTIONS
const STATUS_OPTIONS = AUDIT_STATUS_FILTER_OPTIONS

interface UserOption {
  value: number | string
  label: string
}

const userOptions = ref<UserOption[]>([])
const local = reactive<AuditLogFilters>({ ...(props.modelValue || {}) })

watch(() => props.modelValue, (value) => {
  if (value) Object.assign(local, value)
})

function emitChange(): void {
  const value: AuditLogFilters = { ...local }
  emit('update:modelValue', value)
  emit('change', value)
}

function reset(): void {
  for (const key of Object.keys(local)) delete (local as Record<string, unknown>)[key]
  emitChange()
  emit('reset')
}

onMounted(async () => {
  try {
    const users = await ipcInvoke<Array<{
      id?: number
      nom?: string
      prenom?: string
      email?: string
    }>>('users:list', undefined, { silent: true })
    userOptions.value = (users || [])
      .filter((user) => user.id != null)
      .map((user) => ({
        value: user.id as number,
        label: `${user.prenom || ''} ${user.nom || ''}`.trim() || user.email || `Utilisateur ${user.id}`,
      }))
  } catch {
    userOptions.value = []
  }
})
</script>

<style scoped>
.audit-filters {
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}

.audit-filters__field {
  min-width: 132px;
  flex: 1 1 150px;
}

.audit-filters__period {
  flex: 2 1 280px;
}

.audit-filters__search {
  flex: 2 1 240px;
}

.audit-filters__range {
  display: flex;
  align-items: center;
  gap: 6px;
}

.audit-filters__range > span {
  color: var(--cde-muted);
  font-size: 12px;
}

.audit-filters__actions {
  display: flex;
  gap: 6px;
  align-items: flex-end;
}
</style>
