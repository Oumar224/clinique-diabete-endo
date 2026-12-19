<template>
  <el-form
    ref="formRef"
    :model="localFormData"
    label-position="top"
    :disabled="disabled"
    class="dynamic-form"
  >
    <el-row :gutter="16">
      <template v-for="field in visibleSchema" :key="field.key">
        <el-col
          :span="field.layout?.width ?? 24"
          :xs="24"
          class="dynamic-form__col"
        >
          <el-form-item
            :label="field.type === 'static' ? undefined : field.label"
            :required="field.required"
            :prop="field.key"
            :rules="buildRules(field)"
          >
            <!-- Text input -->
            <el-input
              v-if="field.type === 'text'"
              v-model="localFormData[field.key]"
              :placeholder="field.placeholder"
              :clearable="!disabled"
            />

            <!-- Textarea -->
            <RichTextEditor
              v-else-if="field.type === 'textarea'"
              v-model="localFormData[field.key]"
              :rows="3"
              :placeholder="field.placeholder"
              :readonly="disabled"
            />

            <!-- Number -->
            <el-input-number
              v-else-if="field.type === 'number'"
              v-model="localFormData[field.key]"
              :placeholder="field.placeholder"
              :min="getNumberValidatorParam(field, 'min')"
              :max="getNumberValidatorParam(field, 'max')"
              controls-position="right"
              class="dynamic-form__number"
            />

            <!-- Date picker -->
            <el-date-picker
              v-else-if="field.type === 'date'"
              v-model="localFormData[field.key]"
              type="date"
              value-format="YYYY-MM-DD"
              :placeholder="field.placeholder ?? 'Sélectionner une date'"
              :clearable="!disabled"
              style="width: 100%"
            />

            <!-- Select -->
            <el-select
              v-else-if="field.type === 'select'"
              v-model="localFormData[field.key]"
              :placeholder="field.placeholder ?? 'Sélectionner...'"
              :clearable="!disabled"
              style="width: 100%"
            >
              <el-option
                v-for="opt in field.options ?? []"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>

            <!-- Radio group -->
            <el-radio-group
              v-else-if="field.type === 'radio'"
              v-model="localFormData[field.key]"
            >
              <el-radio
                v-for="opt in field.options ?? []"
                :key="opt.value"
                :value="opt.value"
                :label="opt.label"
              />
            </el-radio-group>

            <!-- Checkbox group -->
            <el-checkbox-group
              v-else-if="field.type === 'checkbox'"
              v-model="localFormData[field.key]"
            >
              <el-checkbox
                v-for="opt in field.options ?? []"
                :key="opt.value"
                :label="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </el-checkbox>
            </el-checkbox-group>

            <!-- Autocomplete -->
            <el-autocomplete
              v-else-if="field.type === 'autocomplete'"
              v-model="localFormData[field.key]"
              :fetch-suggestions="getFetchSuggestions(field)"
              :placeholder="field.placeholder ?? 'Rechercher...'"
              :clearable="!disabled"
              style="width: 100%"
            />

            <!-- Inert static text (formulaires vierges) -->
            <div
              v-else-if="field.type === 'static'"
              class="dynamic-form__static"
            >{{ field.text }}</div>

            <!-- Repeatable group (formulaires vierges) -->
            <div
              v-else-if="field.type === 'repeatable'"
              class="dynamic-form__repeatable"
            >
              <div
                v-for="(row, rowIndex) in repeatableRows(field.key)"
                :key="rowIndex"
                class="dynamic-form__repeatable-row"
              >
                <DynamicFormRenderer
                  :schema="field.fields ?? []"
                  :model-value="row"
                  :disabled="disabled"
                  @update:model-value="updateRepeatableRow(field.key, rowIndex, $event)"
                />
                <el-button
                  v-if="!disabled"
                  size="small"
                  text
                  type="danger"
                  @click="removeRepeatableRow(field.key, rowIndex)"
                >
                  Supprimer
                </el-button>
              </div>
              <el-button
                v-if="!disabled"
                size="small"
                @click="addRepeatableRow(field)"
              >
                Ajouter
              </el-button>
            </div>

            <!-- Nested group of fields (schema v2) -->
            <div
              v-else-if="field.type === 'group'"
              class="dynamic-form__group"
            >
              <h4 v-if="field.label" class="dynamic-form__group-title">{{ field.label }}</h4>
              <DynamicFormRenderer
                :schema="field.fields ?? []"
                :model-value="localFormData"
                :disabled="disabled"
                @update:model-value="mergeNestedData"
              />
            </div>

            <!-- Help text -->
            <span
              v-if="field.helpText"
              class="dynamic-form__help"
            >
              {{ field.helpText }}
            </span>
          </el-form-item>
        </el-col>
      </template>
    </el-row>
  </el-form>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { ElForm } from 'element-plus'
import type { FormFieldSchema, FormFieldValidator } from '@/composables/useClinicalDocuments'
import RichTextEditor from '@/components/patients/RichTextEditor.vue'
import { isRichTextEmpty } from '@/utils/rich-text'

/** Callback of async-validator rules (element-plus form validation). */
type ValidatorCallback = (error?: Error) => void

const props = defineProps<{
  schema: FormFieldSchema[]
  modelValue: Record<string, any>
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, any>]
}>()

const formRef = ref<InstanceType<typeof ElForm> | null>(null)

// Local copy to avoid direct mutation of prop.
// Checkbox fields always get an array model so el-checkbox-group stays interactive
// even when the schema/backend provides no default value.
const localFormData = ref<Record<string, any>>(withCheckboxModels(props.modelValue, props.schema))

watch(
  () => props.modelValue,
  (val) => {
    // Shallow merge: only update keys that changed, preserving local edits
    const needsUpdate = Object.keys({ ...localFormData.value, ...val }).some(k => localFormData.value[k] !== val[k])
    if (needsUpdate) {
      localFormData.value = withCheckboxModels(val, props.schema)
    }
  },
  { deep: true },
)

watch(
  localFormData,
  (val) => {
    emit('update:modelValue', { ...val })
  },
  { deep: true },
)

/** Read a value from the model using a dot-path (`a.b.c`). */
function getValueByPath(data: Record<string, any>, path: string): any {
  if (!path) return undefined
  if (!path.includes('.')) return data[path]
  return path.split('.').reduce<any>((acc, part) => (
    acc == null ? undefined : acc[part]
  ), data)
}

// Filter schema: only show fields whose conditions are met
const visibleSchema = computed(() => {
  return props.schema.filter((field) => {
    if (!field.conditional) return true
    const condVal = getValueByPath(localFormData.value, field.conditional.field)
    return condVal === field.conditional.value
  })
})

function buildRules(field: FormFieldSchema): any[] {
  const rules: any[] = []
  const label = field.label || field.key
  if (field.required) {
    if (field.type === 'textarea') {
      rules.push({
        required: true,
        message: `${label} est requis`,
        trigger: 'blur',
        validator: (_rule: any, value: any, callback: ValidatorCallback) => {
          if (isRichTextEmpty(value)) callback(new Error(`${label} est requis`))
          else callback()
        },
      })
    } else {
      rules.push({ required: true, message: `${label} est requis`, trigger: 'blur' })
    }
  }
  if (field.validators) {
    for (const v of field.validators) {
      const rule = buildValidatorRule(v, field)
      if (rule) rules.push(rule)
    }
  }
  return rules
}

function buildValidatorRule(v: FormFieldValidator, _field: FormFieldSchema): any {
  switch (v.type) {
    case 'email':
      return { type: 'email', message: 'Email invalide', trigger: 'blur' }
    case 'minLength':
      return { min: v.params, message: `Minimum ${v.params} caractères`, trigger: 'blur' }
    case 'maxLength':
      return { max: v.params, message: `Maximum ${v.params} caractères`, trigger: 'blur' }
    case 'pattern':
      return { pattern: new RegExp(v.params), message: 'Format invalide', trigger: 'blur' }
    case 'custom':
      return {
        validator: (_rule: any, value: any, callback: ValidatorCallback) => {
          if (typeof v.params === 'function') {
            const result = v.params(value)
            if (result !== true) {
              callback(new Error(result || 'Valeur invalide'))
            } else {
              callback()
            }
          } else {
            callback()
          }
        },
        trigger: 'blur',
      }
    default:
      return null
  }
}

function getNumberValidatorParam(field: FormFieldSchema, paramType: 'min' | 'max'): number | undefined {
  if (!field.validators) return undefined
  const v = field.validators.find(v => v.type === paramType)
  return v?.params !== undefined ? Number(v.params) : undefined
}

function handleAutocomplete(
  field: FormFieldSchema,
  query: string,
  cb: (results: any[]) => void,
) {
  const options = field.options ?? []
  if (!query) {
    cb(options.slice(0, 10))
    return
  }
  const filtered = options.filter(
    o => o.label.toLowerCase().includes(query.toLowerCase()),
  )
  cb(filtered)
}

function getFetchSuggestions(field: FormFieldSchema) {
  return (query: string, cb: (results: any[]) => void) => {
    handleAutocomplete(field, query, cb)
  }
}

/**
 * Blank-form checkbox fields need an array model for el-checkbox-group.
 * Schema defaults are cloned so no array reference is shared across instances.
 */
function withCheckboxModels(
  data: Record<string, any>,
  schema: FormFieldSchema[],
): Record<string, any> {
  const result: Record<string, any> = { ...data }
  for (const field of schema) {
    if (field.type === 'checkbox') {
      if (!Array.isArray(result[field.key])) {
        result[field.key] = Array.isArray(field.defaultValue) ? [...field.defaultValue] : []
      }
    } else if (field.type === 'group' || field.type === 'repeatable') {
      // Nested schemas share the same model; seed their checkbox keys too.
      const nested = withCheckboxModels(result, field.fields ?? [])
      for (const key of Object.keys(nested)) {
        if (result[key] === undefined) result[key] = nested[key]
      }
    }
  }
  return result
}

/** Merge values emitted by a nested `group` renderer back into the model. */
function mergeNestedData(value: Record<string, any>): void {
  for (const [key, fieldValue] of Object.entries(value ?? {})) {
    localFormData.value[key] = fieldValue
  }
}

function repeatableRows(key: string): Record<string, any>[] {
  const rows = localFormData.value[key]
  return Array.isArray(rows) ? rows : []
}

function addRepeatableRow(field: FormFieldSchema): void {
  const row: Record<string, any> = {}
  for (const sub of field.fields ?? []) {
    if (sub.defaultValue !== undefined) row[sub.key] = sub.defaultValue
  }
  localFormData.value[field.key] = [...repeatableRows(field.key), row]
}

function updateRepeatableRow(key: string, index: number, value: Record<string, any>): void {
  const rows = [...repeatableRows(key)]
  rows[index] = { ...rows[index], ...value }
  localFormData.value[key] = rows
}

function removeRepeatableRow(key: string, index: number): void {
  localFormData.value[key] = repeatableRows(key).filter((_row, i) => i !== index)
}

function validate(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!formRef.value) {
      resolve(true)
      return
    }
    formRef.value.validate((valid: boolean) => {
      resolve(valid)
    })
  })
}

function resetValidation() {
  formRef.value?.clearValidate()
}

defineExpose({ validate, resetValidation, formRef })
</script>

<style scoped lang="scss">
.dynamic-form {
  width: 100%;
}

.dynamic-form__col {
  margin-bottom: 0;
}

.dynamic-form__number {
  width: 100%;

  :deep(.el-input-number__decrease),
  :deep(.el-input-number__increase) {
    display: none;
  }
}

.dynamic-form__help {
  display: block;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-top: 2px;
  line-height: 1.4;
}

.dynamic-form__static {
  /* Notice / avertissement : texte inerte, jamais une section de saisie */
  white-space: pre-line;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  background: var(--el-color-warning-light-9);
  border: 1px solid var(--el-color-warning-light-8);
  border-left: 3px solid var(--el-color-warning);
  border-radius: 4px;
  padding: 8px 12px;
  margin: 4px 0 8px;
}

.dynamic-form__repeatable {
  width: 100%;
}

.dynamic-form__repeatable-row {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px;
  margin-bottom: 8px;
}

.dynamic-form__group {
  width: 100%;
  border-left: 2px solid var(--el-border-color-light);
  padding-left: 12px;
}

.dynamic-form__group-title {
  font-size: 13px;
  font-weight: 600;
  margin: 0 0 8px;
  color: var(--el-text-color-primary);
}
</style>
