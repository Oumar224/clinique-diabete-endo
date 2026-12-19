<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? 'Modifier le type de document' : 'Nouveau type de document'"
    width="920px"
    :close-on-click-modal="false"
    @closed="handleClosed"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="140px"
      label-position="top"
      style="max-width: 100%"
    >
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="Code" prop="code">
            <el-input v-model="form.code" placeholder="Ex: CONSULTATION_NOTE" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="Libellé" prop="label">
            <el-input v-model="form.label" placeholder="Ex: Compte rendu de consultation" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="Catégorie" prop="category">
        <el-select v-model="form.category" placeholder="Sélectionner une catégorie" allow-create filterable style="width: 100%">
          <el-option v-for="cat in CATEGORIES" :key="cat" :label="cat" :value="cat" />
        </el-select>
      </el-form-item>

      <el-form-item label="Types de contact supportés" prop="contactTypes">
        <el-select v-model="form.contactTypes" multiple placeholder="Sélectionner les types de contact" style="width: 100%">
          <el-option label="Consultation" value="consultation" />
          <el-option label="Hospitalisation" value="hospitalisation" />
        </el-select>
      </el-form-item>

      <el-form-item label="Services associés">
        <el-select
          v-model="form.serviceIds"
          multiple
          filterable
          clearable
          placeholder="Services servant ce type de document"
          style="width: 100%"
        >
          <el-option v-for="service in services" :key="service.id" :label="service.name" :value="service.id!" />
        </el-select>
      </el-form-item>

      <el-form-item label="Description">
        <el-input v-model="form.description" type="textarea" :rows="2" placeholder="Description optionnelle" />
      </el-form-item>

      <el-form-item label="Acte médical lié">
        <el-select v-model="form.acteIdDeclenche" placeholder="Sélectionner un acte (optionnel)" clearable filterable style="width: 100%">
          <el-option v-for="acte in medicalActs" :key="acte.id" :label="`${acte.code} — ${acte.label}`" :value="acte.id!">
            <span>{{ acte.code }} — {{ acte.label }}</span>
            <span v-if="acte.service_name" style="float: right; color: var(--el-text-color-secondary); font-size: 12px">
              {{ acte.service_name }}
            </span>
          </el-option>
        </el-select>
        <div v-if="acteIdDeclenche" class="dctf__acte-preview">
          <el-tag size="small" effect="plain" type="warning">Acte: {{ acteLabel }}</el-tag>
        </div>
      </el-form-item>
    </el-form>

    <el-tabs v-model="schemaMode" class="dctf__schema-tabs">
      <!-- ─── Visual builder ─────────────────────────────────────────────── -->
      <el-tab-pane label="Constructeur" name="visual">
        <div class="dctf__builder">
          <el-row :gutter="16">
            <el-col :span="12">
              <label class="dctf__label">Hérite du schéma de</label>
              <el-select v-model="builder.extendsCode" clearable filterable placeholder="Aucun (schéma autonome)" style="width: 100%">
                <el-option v-for="code in availableCodes" :key="code" :label="code" :value="code" />
              </el-select>
            </el-col>
            <el-col :span="12">
              <label class="dctf__label">Onglets masqués (héritage)</label>
              <el-select v-model="builder.hiddenTabs" multiple filterable allow-create placeholder="Aucun" style="width: 100%">
                <el-option v-for="tab in allTabKeys" :key="tab" :label="tab" :value="tab" />
              </el-select>
            </el-col>
          </el-row>

          <div class="dctf__tabs">
            <div v-for="(tab, tabIndex) in builder.tabs" :key="tab.key" class="dctf__tab">
              <div class="dctf__tab-head">
                <el-input v-model="tab.title" placeholder="Titre de l'onglet" class="dctf__title-input" />
                <span class="dctf__key">{{ tab.key }}</span>
                <el-button size="small" :disabled="tabIndex === 0" @click="move(builder.tabs, tabIndex, -1)">↑</el-button>
                <el-button size="small" :disabled="tabIndex === builder.tabs.length - 1" @click="move(builder.tabs, tabIndex, 1)">↓</el-button>
                <el-button size="small" type="danger" @click="builder.tabs.splice(tabIndex, 1)">Supprimer l'onglet</el-button>
              </div>

              <div v-for="(section, sectionIndex) in tab.sections" :key="section.key" class="dctf__section">
                <div class="dctf__section-head">
                  <el-input v-model="section.title" placeholder="Titre de la section" class="dctf__title-input" />
                  <el-select
                    :model-value="section.widget ?? ''"
                    placeholder="Champs standards"
                    clearable
                    class="dctf__widget-select"
                    @update:model-value="setSectionWidget(section, $event)"
                  >
                    <el-option v-for="key in widgetKeys" :key="key" :label="`Widget: ${key}`" :value="key" />
                  </el-select>
                  <el-button size="small" :disabled="sectionIndex === 0" @click="move(tab.sections, sectionIndex, -1)">↑</el-button>
                  <el-button size="small" :disabled="sectionIndex === tab.sections.length - 1" @click="move(tab.sections, sectionIndex, 1)">↓</el-button>
                  <el-button size="small" type="danger" @click="tab.sections.splice(sectionIndex, 1)">Supprimer</el-button>
                </div>

                <template v-if="!section.widget">
                  <div v-for="(field, fieldIndex) in section.fields ?? []" :key="field.key" class="dctf__field">
                    <div class="dctf__field-head">
                      <span class="dctf__key">{{ field.key }}</span>
                      <el-button size="small" :disabled="fieldIndex === 0" @click="move(section.fields!, fieldIndex, -1)">↑</el-button>
                      <el-button size="small" :disabled="fieldIndex === section.fields!.length - 1" @click="move(section.fields!, fieldIndex, 1)">↓</el-button>
                      <el-button size="small" type="danger" @click="section.fields!.splice(fieldIndex, 1)">✕</el-button>
                    </div>
                    <component :is="FieldEditor" :field="field" :widget-keys="widgetKeys" />
                  </div>
                  <el-button size="small" @click="addField(section)">+ Ajouter un champ</el-button>
                </template>
              </div>

              <el-button size="small" @click="addSection(tab)">+ Ajouter une section</el-button>
            </div>

            <el-button @click="addTab">+ Ajouter un onglet</el-button>
          </div>

          <div class="dctf__custom">
            <h4>Champs personnalisés (ajoutés à tous les dossiers)</h4>
            <div v-for="(field, index) in builder.customFields" :key="field.key" class="dctf__field">
              <div class="dctf__field-head">
                <span class="dctf__key">{{ field.key }}</span>
                <el-button size="small" :disabled="index === 0" @click="move(builder.customFields, index, -1)">↑</el-button>
                <el-button size="small" :disabled="index === builder.customFields.length - 1" @click="move(builder.customFields, index, 1)">↓</el-button>
                <el-button size="small" type="danger" @click="builder.customFields.splice(index, 1)">✕</el-button>
              </div>
              <component :is="FieldEditor" :field="field" :widget-keys="widgetKeys" />
            </div>
            <el-button size="small" @click="addCustomField">+ Ajouter un champ personnalisé</el-button>
          </div>
        </div>
      </el-tab-pane>

      <!-- ─── Advanced JSON mode ────────────────────────────────────────── -->
      <el-tab-pane label="JSON avancé" name="json">
        <el-input
          v-model="formSchemaText"
          type="textarea"
          :rows="14"
          placeholder='[{"key": "reason", "label": "Motif", "type": "textarea", "required": true}]'
        />
        <div class="dctf__hint">
          Accepte un tableau de champs (format historique) ou un schéma v2
          <code>{ "version": 2, "extends": "...", "hiddenTabs": [], "tabs": [], "customFields": [] }</code>.
        </div>
      </el-tab-pane>
    </el-tabs>

    <div v-if="schemaError" class="dctf__schema-error">{{ schemaError }}</div>

    <template #footer>
      <el-button @click="visible = false">Annuler</el-button>
      <el-button type="primary" :loading="saving" @click="handleSave">
        {{ isEdit ? 'Enregistrer' : 'Créer' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, nextTick, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'
import { useMedicalActs } from '@/composables/useMedicalActs'
import { useMedicalServices } from '@/composables/useMedicalServices'
import type { ClinicalDocumentTypeDTO } from '@/composables/useClinicalDocuments'
import {
  isV2Schema,
  normalizeFormSchema,
  validateFormSchema,
  type ClinicalFormField,
  type ClinicalFormSection,
  type ClinicalFormTab,
  type FormFieldValidator,
} from '@/utils/clinicalFormSchema'
import { listClinicalWidgetKeys } from '@/components/patients/form-widgets/registry'

const CATEGORIES = [
  'consultation', 'lab', 'delivery', 'other',
  'Protocoles', 'Bilans', 'Comptes rendus', 'Prescriptions',
]

const FIELD_TYPES = [
  'text', 'textarea', 'number', 'date', 'select', 'radio', 'checkbox',
  'autocomplete', 'static', 'repeatable', 'group',
] as const

/** Inline field editor: keeps the visual builder editable without a second file. */
function optionsText(field: ClinicalFormField): string {
  return (field.options ?? []).map(o => `${o.label}=${String(o.value)}`).join('\n')
}

function updateOptionsText(field: ClinicalFormField, text: string): void {
  field.options = text.split('\n').map(line => line.trim()).filter(Boolean).map((line) => {
    const idx = line.indexOf('=')
    const label = (idx >= 0 ? line.slice(0, idx) : line).trim()
    const rawValue = (idx >= 0 ? line.slice(idx + 1) : line).trim()
    return { label, value: rawValue }
  })
}

function validatorsText(field: ClinicalFormField): string {
  return (field.validators ?? []).map(v => v.params === undefined ? v.type : `${v.type}:${String(v.params)}`).join('\n')
}

function updateValidatorsText(field: ClinicalFormField, text: string): void {
  field.validators = text.split('\n').map(line => line.trim()).filter(Boolean).map((line): FormFieldValidator => {
    const idx = line.indexOf(':')
    if (idx < 0) return { type: line }
    return { type: line.slice(0, idx).trim(), params: line.slice(idx + 1).trim() }
  })
}

function condValue(field: ClinicalFormField, prop: 'field' | 'value'): string {
  const value = field.conditional?.[prop]
  return value === undefined || value === null ? '' : String(value)
}

function setConditional(field: ClinicalFormField, prop: 'field' | 'value', value: string): void {
  if (!field.conditional) field.conditional = { field: '', value: '' }
  field.conditional[prop] = value
}

/* eslint-disable vue/no-mutating-props -- éditeur inline mutating le champ du parent */
const FieldEditor = defineComponent({
  name: 'FieldEditor',
  props: { field: { type: Object, required: true }, widgetKeys: { type: Array, default: () => [] } },
  setup(props: any) {
    return () => h('div', { class: 'dctf__editor' }, [
      h('div', { class: 'dctf__editor-row' }, [
        h('input', { class: 'dctf__input', placeholder: 'Clé', value: props.field.key,
          onInput: (e: Event) => { props.field.key = (e.target as HTMLInputElement).value } }),
        h('input', { class: 'dctf__input', placeholder: 'Libellé', value: props.field.label ?? '',
          onInput: (e: Event) => { props.field.label = (e.target as HTMLInputElement).value } }),
        h('select', { class: 'dctf__input', value: props.field.type,
          onChange: (e: Event) => { props.field.type = (e.target as HTMLSelectElement).value } },
          FIELD_TYPES.map(type => h('option', { value: type }, type))),
        h('label', { class: 'dctf__check' }, [
          h('input', { type: 'checkbox', checked: Boolean(props.field.required),
            onChange: (e: Event) => { props.field.required = (e.target as HTMLInputElement).checked } }),
          ' requis',
        ]),
        h('input', { class: 'dctf__input dctf__input--sm', type: 'number', min: 6, max: 24,
          placeholder: 'Largeur /24', value: props.field.layout?.width ?? 24,
          onInput: (e: Event) => { props.field.layout = { width: Number((e.target as HTMLInputElement).value) || 24 } } }),
      ]),
      h('div', { class: 'dctf__editor-row' }, [
        h('input', { class: 'dctf__input', placeholder: 'Placeholder', value: props.field.placeholder ?? '',
          onInput: (e: Event) => { props.field.placeholder = (e.target as HTMLInputElement).value } }),
        h('input', { class: 'dctf__input', placeholder: 'Aide', value: props.field.helpText ?? '',
          onInput: (e: Event) => { props.field.helpText = (e.target as HTMLInputElement).value } }),
        h('input', { class: 'dctf__input', placeholder: 'Condition: champ', value: condValue(props.field, 'field'),
          onInput: (e: Event) => { setConditional(props.field, 'field', (e.target as HTMLInputElement).value) } }),
        h('input', { class: 'dctf__input', placeholder: 'Condition: valeur', value: condValue(props.field, 'value'),
          onInput: (e: Event) => { setConditional(props.field, 'value', (e.target as HTMLInputElement).value) } }),
      ]),
      h('div', { class: 'dctf__editor-row' }, [
        h('textarea', { class: 'dctf__input', rows: 2, placeholder: 'Options (label=valeur, 1 par ligne)',
          value: optionsText(props.field),
          onInput: (e: Event) => { updateOptionsText(props.field, (e.target as HTMLTextAreaElement).value) } }),
        h('textarea', { class: 'dctf__input', rows: 2, placeholder: 'Validations (type:params, 1 par ligne)',
          value: validatorsText(props.field),
          onInput: (e: Event) => { updateValidatorsText(props.field, (e.target as HTMLTextAreaElement).value) } }),
        h('select', { class: 'dctf__input', value: props.field.widget ?? '',
          onChange: (e: Event) => {
            const value = (e.target as HTMLSelectElement).value
            if (value) props.field.widget = value
            else delete props.field.widget
          } },
          [h('option', { value: '' }, 'Widget: aucun'), ...props.widgetKeys.map((key: string) => h('option', { value: key }, key))]),
      ]),
    ])
  },
})
/* eslint-enable vue/no-mutating-props */

const emit = defineEmits<{ saved: [] }>()

const { acts: medicalActs, fetchActs } = useMedicalActs()
const { services, fetchServices } = useMedicalServices()

const formRef = ref<FormInstance | null>(null)
const visible = ref(false)
const isEdit = ref(false)
const editId = ref<string | null>(null)
const saving = ref(false)
const schemaMode = ref<'visual' | 'json'>('visual')
const schemaError = ref('')
const formSchemaText = ref('')
const availableCodes = ref<string[]>([])

const form = reactive({
  code: '',
  label: '',
  category: '',
  description: '',
  acteIdDeclenche: null as number | null,
  contactTypes: [] as string[],
  serviceIds: [] as number[],
})

const builder = reactive<{
  extendsCode: string
  hiddenTabs: string[]
  tabs: ClinicalFormTab[]
  customFields: ClinicalFormField[]
}>({
  extendsCode: '',
  hiddenTabs: [],
  tabs: [],
  customFields: [],
})

const rules = {
  code: [{ required: true, message: 'Le code est requis', trigger: 'blur' }],
  label: [{ required: true, message: 'Le libellé est requis', trigger: 'blur' }],
  category: [{ required: true, message: 'La catégorie est requise', trigger: 'change' }],
}

const acteIdDeclenche = computed(() => form.acteIdDeclenche)
const acteLabel = computed(() => {
  if (!form.acteIdDeclenche) return ''
  const acte = medicalActs.value.find(a => a.id === form.acteIdDeclenche)
  return acte ? `${acte.code} — ${acte.label}` : ''
})

const widgetKeys = computed(() => listClinicalWidgetKeys())
const allTabKeys = computed(() => [
  ...builder.tabs.map(t => t.key),
  ...availableCodes.value.filter(code => code !== form.code),
])

let keyCounter = 0
function uid(prefix: string): string {
  keyCounter += 1
  return `${prefix}_${Date.now().toString(36)}_${keyCounter}`
}

function newField(): ClinicalFormField {
  return { key: uid('field'), label: 'Nouveau champ', type: 'text', layout: { width: 24 } }
}

function addField(section: ClinicalFormSection): void {
  if (!Array.isArray(section.fields)) section.fields = []
  section.fields.push(newField())
}

function addCustomField(): void {
  builder.customFields.push(newField())
}

function addSection(tab: ClinicalFormTab): void {
  tab.sections.push({ key: uid('section'), title: 'Nouvelle section', fields: [] })
}

function addTab(): void {
  builder.tabs.push({ key: uid('tab'), title: 'Nouvel onglet', sections: [{ key: uid('section'), title: 'Section', fields: [] }] })
}

function move<T>(list: T[], index: number, delta: number): void {
  const target = index + delta
  if (target < 0 || target >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(target, 0, item)
}

function setSectionWidget(section: ClinicalFormSection, value: string | undefined): void {
  if (value) section.widget = value
  else delete section.widget
}

async function ensureOptionsLoaded(): Promise<void> {
  if (medicalActs.value.length === 0) await fetchActs()
  if (services.value.length === 0) await fetchServices(true).catch(() => undefined)
  try {
    const types = await ipcInvoke<ClinicalDocumentTypeDTO[]>('clinical-documents:get-types')
    availableCodes.value = Array.isArray(types) ? types.map(t => t.code).filter(Boolean) : []
  } catch {
    availableCodes.value = []
  }
}

function loadBuilder(schema: unknown): void {
  builder.extendsCode = ''
  builder.hiddenTabs = []
  builder.tabs = []
  builder.customFields = []

  if (isV2Schema(schema)) {
    builder.extendsCode = schema.extends ?? ''
    builder.hiddenTabs = [...(schema.hiddenTabs ?? [])]
    builder.tabs = JSON.parse(JSON.stringify(schema.tabs ?? []))
    builder.customFields = JSON.parse(JSON.stringify(schema.customFields ?? []))
    schemaMode.value = 'visual'
  } else {
    const normalized = normalizeFormSchema(schema ?? [])
    builder.tabs = normalized.tabs ?? []
    builder.customFields = normalized.customFields ?? []
    // Existing legacy schemas stay in JSON mode to avoid silently rewriting them.
    schemaMode.value = Array.isArray(schema) && schema.length > 0 ? 'json' : 'visual'
  }
}

async function open(row?: ClinicalDocumentTypeDTO): Promise<void> {
  await ensureOptionsLoaded()
  if (row) {
    isEdit.value = true
    editId.value = row.id
    form.code = row.code
    form.label = row.label
    form.category = row.category
    form.description = row.description ?? ''
    form.acteIdDeclenche = row.acteIdDeclenche ?? null
    form.contactTypes = row.contactTypes ?? []
    form.serviceIds = row.serviceIds ?? []
    formSchemaText.value = JSON.stringify(row.formSchema ?? [], null, 2)
  } else {
    isEdit.value = false
    editId.value = null
    form.code = ''
    form.label = ''
    form.category = ''
    form.description = ''
    form.acteIdDeclenche = null
    form.contactTypes = []
    form.serviceIds = []
    formSchemaText.value = '[]'
  }
  loadBuilder(row?.formSchema ?? [])
  schemaError.value = ''
  await nextTick()
  visible.value = true
}

function handleClosed(): void {
  formRef.value?.resetFields()
}

async function handleSave(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  let formSchema: unknown
  if (schemaMode.value === 'json') {
    try {
      formSchema = JSON.parse(formSchemaText.value)
    } catch (e) {
      schemaError.value = `JSON invalide: ${(e as Error).message}`
      return
    }
  } else {
    formSchema = {
      version: 2,
      ...(builder.extendsCode ? { extends: builder.extendsCode } : {}),
      ...(builder.hiddenTabs.length ? { hiddenTabs: builder.hiddenTabs } : {}),
      tabs: builder.tabs,
      ...(builder.customFields.length ? { customFields: builder.customFields } : {}),
    }
  }

  const errors = validateFormSchema(formSchema)
  if (errors.length > 0) {
    schemaError.value = errors.join(' ; ')
    return
  }
  schemaError.value = ''

  saving.value = true
  try {
    const payload = {
      code: form.code,
      label: form.label,
      category: form.category,
      description: form.description || null,
      acteIdDeclenche: form.acteIdDeclenche,
      contactTypes: form.contactTypes,
      serviceIds: form.serviceIds,
      formSchema,
    }
    if (isEdit.value && editId.value) {
      await ipcInvoke('clinical-documents:update-type', { id: editId.value, ...payload })
      ElMessage.success('Type de document modifié')
    } else {
      await ipcInvoke('clinical-documents:create-type', payload)
      ElMessage.success('Type de document créé')
    }
    visible.value = false
    emit('saved')
  } catch (e) {
    ElMessage.error(`Erreur: ${(e as Error).message}`)
  } finally {
    saving.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.dctf__schema-error {
  color: var(--el-color-danger);
  font-size: 12px;
  margin-top: 4px;
}

.dctf__acte-preview {
  margin-top: 6px;
}

.dctf__label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 4px;
}

.dctf__builder {
  max-height: 60vh;
  overflow-y: auto;
  padding-right: 6px;
}

.dctf__tabs {
  margin: 12px 0;
}

.dctf__tab {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 10px;
}

.dctf__tab-head,
.dctf__section-head,
.dctf__field-head,
.dctf__editor-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.dctf__section {
  border-left: 2px solid var(--el-color-primary-light-7);
  padding: 8px 0 8px 10px;
  margin: 8px 0;
}

.dctf__field {
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  padding: 8px;
  margin: 6px 0;
}

.dctf__title-input { max-width: 260px; }
.dctf__widget-select { max-width: 200px; }
.dctf__key { font-family: monospace; font-size: 11px; color: var(--el-text-color-secondary); }
.dctf__input { flex: 1 1 160px; min-width: 120px; }
.dctf__input--sm { max-width: 110px; flex: 0 1 110px; }
.dctf__check { font-size: 12px; white-space: nowrap; }
.dctf__custom { margin-top: 16px; border-top: 1px solid var(--el-border-color-light); padding-top: 12px; }
.dctf__hint { font-size: 12px; color: var(--el-text-color-secondary); margin-top: 6px; }
</style>
