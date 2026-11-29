<template>
  <div class="cde-blank-template-manager">
    <div class="cde-toolbar">
      <div class="cde-toolbar__actions">
        <el-button type="primary" @click="openEditor(null)">Nouveau modèle</el-button>
      </div>
    </div>

    <div class="cde-table-card">
      <el-table :data="allTemplates" style="width:100%" size="small">
        <el-table-column label="Code" width="220">
          <template #default="{ row }">{{ row.code }}</template>
        </el-table-column>
        <el-table-column label="Libellé" min-width="240">
          <template #default="{ row }">{{ row.label }}</template>
        </el-table-column>
        <el-table-column label="Catégorie" width="140">
          <template #default="{ row }">{{ row.category }}</template>
        </el-table-column>
        <el-table-column label="Actif" width="90">
          <template #default="{ row }">
            <el-switch
              :model-value="row.active"
              @update:model-value="toggleActive(row, $event)"
            />
          </template>
        </el-table-column>
        <el-table-column label="Actions" width="100">
          <template #default="{ row }">
            <el-button text type="primary" @click="openEditor(row)">Modifier</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" :title="isEdit ? 'Modifier le modèle' : 'Nouveau modèle'" width="720px">
      <el-form label-position="top">
        <div v-if="errorMessage" class="cde-blank-template-manager__error">{{ errorMessage }}</div>
        <el-form-item label="Code" v-if="!isEdit">
          <el-input v-model="form.code" placeholder="Ex: fiche-pratique-hdj" />
        </el-form-item>
        <el-form-item label="Libellé">
          <el-input v-model="form.label" />
        </el-form-item>
        <el-form-item label="Description">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="Catégorie">
          <el-select v-model="form.category">
            <el-option label="Fiche" value="fiche" />
            <el-option label="Lettre" value="lettre" />
            <el-option label="Ordonnance" value="ordonnance" />
            <el-option label="Protocole" value="protocole" />
          </el-select>
        </el-form-item>
        <el-form-item label="Schéma du formulaire (JSON)">
          <el-input v-model="schemaText" type="textarea" :rows="12" />
          <div v-if="schemaError" class="cde-blank-template-manager__error">{{ schemaError }}</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">Annuler</el-button>
        <el-button type="primary" @click="saveEditor">{{ isEdit ? 'Enregistrer' : 'Créer' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import type {
  BlankFormCategory,
  BlankFormTemplateDto,
  FormSchema,
} from '@/composables/useBlankForms'
import { useBlankForms } from '@/composables/useBlankForms'

const { allTemplates, fetchAllTemplates, updateTemplate, createTemplate } = useBlankForms()

const dialogVisible = ref(false)
const isEdit = ref(false)
const editId = ref<string | null>(null)
const schemaText = ref('{"sections":[]}')
const schemaError = ref('')
const errorMessage = ref('')
const form = reactive({
  code: '',
  label: '',
  description: '',
  category: 'fiche' as BlankFormCategory,
})

onMounted(() => { void fetchAllTemplates() })

function openEditor(template: BlankFormTemplateDto | null): void {
  isEdit.value = template != null
  editId.value = template?.id ?? null
  form.code = template?.code ?? ''
  form.label = template?.label ?? ''
  form.description = template?.description ?? ''
  form.category = template?.category ?? 'fiche'
  schemaText.value = JSON.stringify(template?.formSchema ?? { sections: [] }, null, 2)
  schemaError.value = ''
  errorMessage.value = ''
  dialogVisible.value = true
}

async function toggleActive(template: BlankFormTemplateDto, active: boolean | string | number): Promise<void> {
  const isActive = active === true || active === 'true' || active === 1
  await updateTemplate({ id: template.id, active: isActive })
}

const FIELD_TYPES: readonly string[] = [
  'text', 'textarea', 'number', 'date', 'select', 'radio',
  'checkbox', 'autocomplete', 'static', 'repeatable',
]

type SchemaObject = Record<string, unknown>

function validateSchema(value: unknown): string | null {
  if (!value || typeof value !== 'object' || !Array.isArray((value as SchemaObject).sections)) {
    return 'Le schéma doit contenir une propriété "sections" (tableau)'
  }
  const sections = (value as SchemaObject).sections as unknown[]
  const sectionKeys = new Set<string>()
  for (const [i, rawSection] of sections.entries()) {
    if (!rawSection || typeof rawSection !== 'object') {
      return `La section ${i + 1} doit être un objet`
    }
    const section = rawSection as SchemaObject
    if (typeof section.key !== 'string' || section.key.trim() === '') {
      return `La section ${i + 1} doit avoir une clé non vide`
    }
    if (sectionKeys.has(section.key)) {
      return `Clé de section dupliquée : ${section.key}`
    }
    sectionKeys.add(section.key)
    if (!Array.isArray(section.fields)) {
      return `La section "${section.key}" doit avoir un tableau "fields"`
    }
    const fieldKeys = new Set<string>()
    for (const [j, rawField] of (section.fields as unknown[]).entries()) {
      if (!rawField || typeof rawField !== 'object') {
        return `Le champ ${j + 1} de la section "${section.key}" doit être un objet`
      }
      const field = rawField as SchemaObject
      if (typeof field.key !== 'string' || field.key.trim() === '') {
        return `Le champ ${j + 1} de la section "${section.key}" doit avoir une clé non vide`
      }
      if (fieldKeys.has(field.key)) {
        return `Clé de champ dupliquée dans la section "${section.key}" : ${field.key}`
      }
      fieldKeys.add(field.key)
      if (typeof field.label !== 'string') {
        return `Le champ "${field.key}" doit avoir un libellé (chaîne de caractères)`
      }
      if (typeof field.type !== 'string' || !FIELD_TYPES.includes(field.type)) {
        return `Type de champ invalide pour "${field.key}" : ${String(field.type)}`
      }
      if (field.type === 'static' && field.text !== undefined && typeof field.text !== 'string') {
        return `Le champ statique "${field.key}" doit avoir un texte de type chaîne`
      }
      if (field.type === 'repeatable' && !Array.isArray(field.fields)) {
        return `Le champ répétable "${field.key}" doit avoir un tableau "fields"`
      }
    }
  }
  return null
}

function parseSchema(): FormSchema | null {
  let value: unknown
  try {
    value = JSON.parse(schemaText.value)
  } catch (e) {
    schemaError.value = `JSON invalide : ${(e as Error).message}`
    return null
  }
  const problem = validateSchema(value)
  if (problem) {
    schemaError.value = `Schéma invalide : ${problem}`
    return null
  }
  schemaError.value = ''
  return value as FormSchema
}

async function saveEditor(): Promise<void> {
  errorMessage.value = ''
  const formSchema = parseSchema()
  if (!formSchema) return
  let saved: boolean
  if (isEdit.value && editId.value) {
    saved = await updateTemplate({
      id: editId.value,
      label: form.label,
      description: form.description || null,
      category: form.category,
      formSchema,
    })
  } else {
    saved = await createTemplate({
      code: form.code,
      label: form.label,
      description: form.description || null,
      category: form.category,
      formSchema,
    })
  }
  if (!saved) {
    errorMessage.value = 'Échec de l’enregistrement : veuillez réessayer.'
    return
  }
  dialogVisible.value = false
}
</script>

<style scoped>
.cde-blank-template-manager { display: flex; flex-direction: column; gap: 12px; }
.cde-blank-template-manager__error { color: var(--el-color-danger); font-size: 12px; margin-top: 4px; }
</style>
