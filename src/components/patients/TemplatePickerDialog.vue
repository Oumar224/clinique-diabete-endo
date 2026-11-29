<template>
  <el-dialog
    :model-value="visible"
    title="Choisir un formulaire vierge"
    width="720px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="cde-template-picker">
      <el-input
        v-model="search"
        placeholder="Rechercher un modèle…"
        clearable
      />
      <div v-if="grouped.length === 0" class="cde-template-picker__empty">
        Aucun modèle ne correspond à la recherche.
      </div>
      <div v-for="group in grouped" :key="group.category" class="cde-template-picker__group">
        <h3 class="cde-template-picker__group-title">{{ categoryLabel(group.category) }}</h3>
        <div class="cde-template-picker__cards">
          <button
            v-for="template in group.templates"
            :key="template.id"
            type="button"
            class="cde-template-picker__card"
            @click="$emit('select', template.code)"
          >
            <span class="cde-template-picker__card-label">{{ template.label }}</span>
            <span class="cde-template-picker__card-desc">{{ template.description }}</span>
          </button>
        </div>
      </div>
    </div>
    <template #footer>
      <el-button @click="$emit('update:visible', false)">Annuler</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BlankFormCategory, BlankFormTemplateDto } from '@/composables/useBlankForms'

const props = defineProps<{
  visible: boolean
  templates: BlankFormTemplateDto[]
}>()

defineEmits<{
  'update:visible': [value: boolean]
  select: [code: string]
}>()

const search = ref('')

const CATEGORY_LABELS: Record<BlankFormCategory, string> = {
  fiche: 'Fiches',
  lettre: 'Lettres',
  ordonnance: 'Ordonnances',
  protocole: 'Protocoles',
}

function categoryLabel(category: BlankFormCategory): string {
  return CATEGORY_LABELS[category] ?? category
}

const grouped = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const matches = props.templates.filter((template) =>
    !needle || template.label.toLowerCase().includes(needle) ||
    (template.description ?? '').toLowerCase().includes(needle),
  )
  const order: BlankFormCategory[] = ['fiche', 'lettre', 'ordonnance', 'protocole']
  return order
    .map((category) => ({
      category,
      templates: matches.filter((template) => template.category === category),
    }))
    .filter((group) => group.templates.length > 0)
})
</script>

<style scoped>
.cde-template-picker {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cde-template-picker__group-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--cde-text, #12211F);
}

.cde-template-picker__cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.cde-template-picker__card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  padding: 10px 12px;
  border: 1px solid var(--cde-border);
  border-radius: 6px;
  background: var(--cde-surface, #fff);
  cursor: pointer;
  font: inherit;
}

.cde-template-picker__card:hover {
  border-color: var(--cde-accent);
  background: var(--cde-surface-tint);
}

.cde-template-picker__card-label {
  font-weight: 600;
  font-size: 13px;
}

.cde-template-picker__card-desc {
  font-size: 11px;
  color: var(--cde-muted);
}

.cde-template-picker__empty {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: var(--cde-muted);
}
</style>
