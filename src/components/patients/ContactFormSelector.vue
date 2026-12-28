<template>
  <div class="contact-form-selector">
    <!-- Service filter -->
    <div class="contact-form-selector__filter">
      <div class="contact-form-selector__filter-label">
        Service
      </div>
      <el-select
        v-model="selectedServiceId"
        placeholder="Filtrer par service"
        clearable
        filterable
        style="width: 320px"
        @change="loadDocumentTypes"
      >
        <el-option
          v-for="svc in services"
          :key="svc.id"
          :label="svc.name"
          :value="svc.id!"
        />
      </el-select>
    </div>

    <!-- Auto-resolved document type (preselected, user can change it) -->
    <div class="contact-form-selector__filter">
      <div class="contact-form-selector__filter-label">
        Type de document
      </div>
      <el-select
        v-model="selectedTypeId"
        placeholder="Sélectionner un type"
        filterable
        style="width: 320px"
        @change="handleTypeSelectionChange"
      >
        <el-option
          v-for="dt in filteredDocumentTypes"
          :key="dt.id"
          :label="dt.label"
          :value="dt.id"
        />
      </el-select>
      <el-button
        type="primary"
        :disabled="!selectedTypeId"
        :loading="creatingId === selectedTypeId"
        @click="handleCreate()"
      >
        {{ creatingId === selectedTypeId ? 'Création...' : 'Créer' }}
      </el-button>
    </div>

    <!-- Loading state -->
    <div v-if="loadingTypes" class="contact-form-selector__loading">
      <el-skeleton :rows="6" animated />
    </div>

    <!-- Empty state -->
    <el-empty
      v-else-if="groupedTypes.length === 0"
      description="Aucun document disponible"
      :image-size="80"
    />

    <!-- Accordion catalog -->
    <el-collapse
      v-else
      v-model="openCategories"
      class="contact-form-selector__accordion"
    >
      <el-collapse-item
        v-for="group in groupedTypes"
        :key="group.category"
        :name="group.category"
      >
        <template #title>
          <div class="contact-form-selector__group-title">
            <span class="contact-form-selector__group-icon">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <rect x="1.5" y="1.5" width="11" height="11" rx="1" stroke="currentColor" stroke-width="0.8" fill="currentColor" fill-opacity="0.1"/>
                <path d="M4 7H10" stroke="currentColor" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
            </span>
            <span class="contact-form-selector__group-label">{{ group.category }}</span>
            <el-tag size="small" type="info" effect="plain" class="contact-form-selector__group-count">
              {{ group.types.length }}
            </el-tag>
          </div>
        </template>

        <div class="contact-form-selector__items">
          <div
            v-for="docType in group.types"
            :key="docType.id"
            class="contact-form-selector__item"
          >
            <div class="contact-form-selector__item-info">
              <div class="contact-form-selector__item-label">
                {{ docType.label }}
              </div>
              <div v-if="docType.acteLabel || docType.prixUnitaire != null" class="contact-form-selector__item-acte">
                <el-tag
                  size="small"
                  effect="plain"
                  type="warning"
                  class="contact-form-selector__item-badge"
                >
                  {{ docType.acteLabel ?? 'Acte' }}
                  <span v-if="docType.prixUnitaire != null" class="contact-form-selector__item-price">
                    — {{ formatPrice(docType.prixUnitaire) }}
                  </span>
                </el-tag>
              </div>
            </div>

            <el-button
              type="primary"
              size="small"
              :loading="creatingId === docType.id"
              @click="handleCreate(docType)"
            >
              {{ creatingId === docType.id ? 'Création...' : 'Nouveau' }}
            </el-button>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useClinicalDocuments, type ClinicalDocumentTypeDTO } from '@/composables/useClinicalDocuments'
import { useMedicalServices } from '@/composables/useMedicalServices'
import { useAuth } from '@/composables/useAuth'
import { useCurrencies } from '@/composables/useCurrencies'
import { useEncounters, type EncounterDto } from '@/composables/useEncounters'
import {
  isClinicalDocumentTypeActive,
  resolveClinicalDocumentTypeForEncounter,
  resolveEncounterServiceId,
  supportsClinicalContactType,
} from '@/utils/clinicalDocumentTypeResolver'

const props = defineProps<{
  contactId: string
  /** Restreint le catalogue à ces codes de types de documents (undefined = tous). */
  filterCodes?: string[]
}>()

const emit = defineEmits<{
  'document-created': [documentId: string]
}>()

const {
  createDocumentWithActe,
  fetchDocumentTypesWithPricing,
  isContactExpired,
  checkContactExpired,
} = useClinicalDocuments()

const { services, fetchServices } = useMedicalServices()
const { user } = useAuth()
const { formatCurrency } = useCurrencies()
const { getEncounter } = useEncounters()

function formatPrice(amount: number): string {
  return formatCurrency(amount)
}

const selectedServiceId = ref<number | undefined>(undefined)
const openCategories = ref<string[]>([])
const allDocumentTypes = ref<ClinicalDocumentTypeDTO[]>([])
const loadingTypes = ref(false)
const creatingId = ref<string | null>(null)
const contactType = ref<string>('')
const detectedEncounter = ref<EncounterDto | null>(null)
const selectedTypeId = ref('')
const userSelectedType = ref(false)

// Document types allowed by the optional code restriction and active status.
const codeRestrictedDocumentTypes = computed(() => {
  const codes = props.filterCodes
  const activeTypes = allDocumentTypes.value.filter(isClinicalDocumentTypeActive)
  if (!codes || codes.length === 0) return activeTypes
  return activeTypes.filter(dt => codes.includes(dt.code))
})

// Single source of truth for the auto-selected document type.
const resolvedDocumentType = computed(() =>
  resolveClinicalDocumentTypeForEncounter(detectedEncounter.value, codeRestrictedDocumentTypes.value),
)

function applyResolvedDocumentType(force = false): void {
  if (!force && userSelectedType.value) return
  selectedTypeId.value = resolvedDocumentType.value?.id ?? ''
}

function handleTypeSelectionChange(): void {
  userSelectedType.value = true
}

// Filter document types based on contact_type using DB-driven contactTypes array
const filteredDocumentTypes = computed(() => {
  const ct = contactType.value
  if (!ct) return codeRestrictedDocumentTypes.value
  return codeRestrictedDocumentTypes.value.filter(dt =>
    supportsClinicalContactType(dt, ct),
  )
})

// Group document types by category, optionally filtered by service
const groupedTypes = computed(() => {
  const filtered = selectedServiceId.value
    ? filteredDocumentTypes.value
    : filteredDocumentTypes.value

  const groups = new Map<string, ClinicalDocumentTypeDTO[]>()
  for (const dt of filtered) {
    const cat = dt.category || 'Autres'
    if (!groups.has(cat)) groups.set(cat, [])
    groups.get(cat)!.push(dt)
  }

  return Array.from(groups.entries()).map(([category, types]) => ({
    category,
    types,
  }))
})

onMounted(async () => {
  await Promise.all([
    fetchServices(true),
    checkContactExpired(props.contactId),
  ])

  // Auto-detect service from contact
  await autoDetectService()
  await loadDocumentTypes()
})

watch(() => props.contactId, async (newId) => {
  if (newId) {
    await checkContactExpired(newId)
    await autoDetectService()
    await loadDocumentTypes()
  }
})

async function autoDetectService() {
  try {
    const encounter = await getEncounter(Number(props.contactId))
    detectedEncounter.value = encounter
    selectedServiceId.value = resolveEncounterServiceId(encounter) ?? undefined
    contactType.value = encounter?.contact_type ?? ''
    userSelectedType.value = false
    applyResolvedDocumentType(true)
  } catch {
    detectedEncounter.value = null
    selectedServiceId.value = undefined
    contactType.value = ''
    userSelectedType.value = false
    applyResolvedDocumentType(true)
    // Silent fallback — user will pick manually
  }
}

async function loadDocumentTypes() {
  loadingTypes.value = true
  try {
    allDocumentTypes.value = await fetchDocumentTypesWithPricing()
    applyResolvedDocumentType()
    // Auto-open first category
    if (allDocumentTypes.value.length > 0 && openCategories.value.length === 0) {
      const cats = new Set(allDocumentTypes.value.map(d => d.category || 'Autres'))
      openCategories.value = [Array.from(cats)[0]]
    }
  } finally {
    loadingTypes.value = false
  }
}

async function handleCreate(docType?: ClinicalDocumentTypeDTO) {
  const targetType =
    docType
    ?? filteredDocumentTypes.value.find(dt => dt.id === selectedTypeId.value)
    ?? resolvedDocumentType.value
  if (!targetType) return
  if (docType) userSelectedType.value = true
  selectedTypeId.value = targetType.id

  // Check contact expiration
  if (isContactExpired.value) {
    ElMessageBox.alert(
      'Ce contact est clôturé (tous les documents signés ou clôture manuelle). Impossible de créer un nouveau document.',
      'Contact clôturé',
      {
        confirmButtonText: 'OK',
        type: 'warning',
      },
    )
    return
  }

  creatingId.value = targetType.id
  const serviceId = selectedServiceId.value?.toString() ?? ''
  const createdBy = user.value?.id?.toString() ?? ''

  const result = await createDocumentWithActe(
    targetType.id,
    props.contactId,
    serviceId,
    createdBy,
  )

  if (result.document) {
    const acteMsg = result.acteId
      ? ` + Acte lié${result.prixUnitaire != null ? ` (${formatPrice(result.prixUnitaire)})` : ''}`
      : ''
    ElMessage.success(`Document "${targetType.label}" créé${acteMsg}`)
    emit('document-created', result.document.id)
  }

  creatingId.value = null
}
</script>

<style scoped lang="scss">
.contact-form-selector {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.contact-form-selector__filter {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.contact-form-selector__filter-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.contact-form-selector__loading {
  padding: 16px 0;
}

.contact-form-selector__accordion {
  flex: 1;
  overflow-y: auto;
}

.contact-form-selector__group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
}

.contact-form-selector__group-icon {
  display: flex;
  align-items: center;
  color: var(--el-color-primary);
}

.contact-form-selector__group-count {
  margin-left: auto;
}

.contact-form-selector__items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 0;
}

.contact-form-selector__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid var(--cde-border);
  transition: background-color 0.15s ease, border-color 0.15s ease;

  &:hover {
    background-color: var(--cde-surface-tint);
    border-color: var(--cde-border);
  }
}

.contact-form-selector__item-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.contact-form-selector__item-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.contact-form-selector__item-acte {
  display: flex;
  align-items: center;
  gap: 4px;
}

.contact-form-selector__item-badge {
  font-size: 11px;
}

.contact-form-selector__item-price {
  font-weight: 600;
}
</style>
