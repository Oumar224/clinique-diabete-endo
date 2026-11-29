// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import BlankFormTemplateManager from '../BlankFormTemplateManager.vue'

const mocks = vi.hoisted(() => ({
  fetchAllTemplates: vi.fn(),
  updateTemplate: vi.fn(),
  createTemplate: vi.fn(),
  state: { allTemplates: [] as any[] },
}))

vi.mock('@/composables/useBlankForms', () => ({
  useBlankForms: () => ({
    allTemplates: { value: mocks.state.allTemplates },
    loading: { value: false },
    fetchAllTemplates: mocks.fetchAllTemplates,
    updateTemplate: mocks.updateTemplate,
    createTemplate: mocks.createTemplate,
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const stubs = {
  'el-table': { template: '<div class="el-table"><div v-for="(row,i) in (data||[])" :key="i" class="el-table__row"><slot :row="row" /></div></div>', props: ['data'] },
  'el-table-column': { template: '<div class="el-table-column"><slot :row="{ id: \'tpl-1\', code: \'lettre-demande-avis\', label: \'Lettre de demande avis\', category: \'lettre\', active: true }" /></div>' },
  'el-button': { template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>', emits: ['click'] },
  'el-switch': { template: '<input class="el-switch" type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />', props: ['modelValue'], emits: ['update:modelValue'] },
  'el-dialog': { template: '<div v-if="modelValue" class="el-dialog">{{ title }}<slot /><slot name="footer" /></div>', props: ['modelValue', 'title'] },
  'el-form': { template: '<form><slot /></form>' },
  'el-form-item': { template: '<div class="el-form-item"><label>{{ label }}</label><slot /></div>', props: ['label'] },
  'el-input': { template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'type', 'rows'], emits: ['update:modelValue'] },
  'el-select': { template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>', props: ['modelValue'], emits: ['update:modelValue'] },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
}

function makeTemplate(overrides: Record<string, any> = {}) {
  return {
    id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
    description: '', category: 'lettre' as const, active: true,
    formSchema: { sections: [] },
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    ...overrides,
  }
}

describe('BlankFormTemplateManager', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.allTemplates = [makeTemplate()]
    mocks.fetchAllTemplates.mockResolvedValue(undefined)
    mocks.updateTemplate.mockResolvedValue(true)
    mocks.createTemplate.mockResolvedValue(true)
  })

  it('loads all templates on mount', async () => {
    mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    expect(mocks.fetchAllTemplates).toHaveBeenCalledTimes(1)
  })

  it('toggles active through updateTemplate', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    await wrapper.vm.toggleActive(makeTemplate(), false)
    expect(mocks.updateTemplate).toHaveBeenCalledWith({ id: 'tpl-1', active: false })
  })

  it('refuses to save an invalid JSON schema', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(makeTemplate())
    wrapper.vm.schemaText = '{ invalid'
    await wrapper.vm.saveEditor()
    expect(wrapper.vm.schemaError).toContain('JSON invalide')
    expect(mocks.updateTemplate).not.toHaveBeenCalled()
  })

  it('saves a valid edited schema', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(makeTemplate())
    wrapper.vm.form.label = 'Lettre modifiée'
    wrapper.vm.schemaText = JSON.stringify({ sections: [{ key: 's', fields: [] }] })
    await wrapper.vm.saveEditor()
    expect(mocks.updateTemplate).toHaveBeenCalledWith(expect.objectContaining({
      id: 'tpl-1', label: 'Lettre modifiée',
      formSchema: { sections: [{ key: 's', fields: [] }] },
    }))
  })

  it('creates a new template on a valid save', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(null)
    wrapper.vm.form.code = 'fiche-pratique-hdj'
    wrapper.vm.form.label = 'Fiche pratique HDJ'
    await wrapper.vm.saveEditor()
    expect(mocks.createTemplate).toHaveBeenCalledWith(expect.objectContaining({
      code: 'fiche-pratique-hdj', label: 'Fiche pratique HDJ',
      formSchema: { sections: [] },
    }))
    expect(wrapper.vm.dialogVisible).toBe(false)
  })

  it('keeps the dialog open and shows an error when updateTemplate fails', async () => {
    mocks.updateTemplate.mockResolvedValueOnce(false)
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(makeTemplate())
    await wrapper.vm.saveEditor()
    expect(wrapper.vm.dialogVisible).toBe(true)
    expect(wrapper.vm.errorMessage).toContain('enregistrement')
  })

  it('keeps the dialog open and shows an error when createTemplate fails', async () => {
    mocks.createTemplate.mockResolvedValueOnce(false)
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(null)
    await wrapper.vm.saveEditor()
    expect(mocks.createTemplate).toHaveBeenCalledTimes(1)
    expect(wrapper.vm.dialogVisible).toBe(true)
    expect(wrapper.vm.errorMessage).toContain('enregistrement')
  })

  it.each([
    ['{ "foo": 1 }'],
    ['{ "sections": "x" }'],
    [JSON.stringify({ sections: [{ key: 's' }] })],
    [JSON.stringify({ sections: [{ key: '', fields: [] }] })],
    [JSON.stringify({ sections: [{ key: 's', fields: [] }, { key: 's', fields: [] }] })],
    [JSON.stringify({ sections: [{ key: 's', fields: [
      { key: 'f', label: 'F', type: 'text' },
      { key: 'f', label: 'F2', type: 'text' },
    ] }] })],
    [JSON.stringify({ sections: [{ key: 's', fields: [{ key: 'f', label: 'F', type: 'unknown' }] }] })],
    [JSON.stringify({ sections: [{ key: 's', fields: [{ key: 'f', label: 'F', type: 'static', text: 7 }] }] })],
    [JSON.stringify({ sections: [{ key: 's', fields: [{ key: 'f', label: 'F', type: 'repeatable' }] }] })],
  ])('parseSchema rejects invalid schema %s', async (schemaText) => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.schemaText = schemaText
    expect(wrapper.vm.parseSchema()).toBeNull()
    expect(wrapper.vm.schemaError).toContain('Schéma invalide')
    expect(wrapper.vm.schemaError).not.toContain('JSON invalide')
  })

  it('accepts a well-formed schema covering every field type', async () => {
    const schema = { sections: [{ key: 'identite', title: 'Identité', fields: [
      { key: 'nom', label: 'Nom', type: 'text' },
      { key: 'observations', label: 'Observations', type: 'textarea' },
      { key: 'poids', label: 'Poids', type: 'number' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'motif', label: 'Motif', type: 'select' },
      { key: 'reponse', label: 'Réponse', type: 'radio' },
      { key: 'oui', label: 'Oui', type: 'checkbox' },
      { key: 'medecin', label: 'Médecin', type: 'autocomplete' },
      { key: 'note', label: 'Note', type: 'static', text: 'Information' },
      { key: 'traitements', label: 'Traitements', type: 'repeatable', fields: [
        { key: 'nom', label: 'Nom', type: 'text' },
      ] },
    ] }] }
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.schemaText = JSON.stringify(schema)
    expect(wrapper.vm.parseSchema()).toEqual(schema)
    expect(wrapper.vm.schemaError).toBe('')
  })

  it('accepts shipped static blank cells with empty or absent text', async () => {
    const blankCell = {
      key: 'dose_7_1', label: '3,50–4,00 — Déjeuner', type: 'static',
      text: '', layout: { width: 6 },
    }
    const schema = { sections: [
      { key: 'grille', title: 'Grille d’ajustement', fields: [blankCell] },
    ] }
    const { text: _text, ...withoutText } = blankCell
    const schemaWithoutText = { sections: [
      { key: 'grille', title: 'Grille d’ajustement', fields: [withoutText] },
    ] }
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.schemaText = JSON.stringify(schema)
    expect(wrapper.vm.parseSchema()).toEqual(schema)
    wrapper.vm.schemaText = JSON.stringify(schemaWithoutText)
    expect(wrapper.vm.parseSchema()).toEqual(schemaWithoutText)
    expect(wrapper.vm.schemaError).toBe('')
  })

  it('normalizes string and numeric active values in toggleActive', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    await wrapper.vm.toggleActive(makeTemplate(), 'false')
    expect(mocks.updateTemplate).toHaveBeenCalledWith({ id: 'tpl-1', active: false })
    await wrapper.vm.toggleActive(makeTemplate(), 'true')
    expect(mocks.updateTemplate).toHaveBeenLastCalledWith({ id: 'tpl-1', active: true })
    await wrapper.vm.toggleActive(makeTemplate(), 1)
    expect(mocks.updateTemplate).toHaveBeenLastCalledWith({ id: 'tpl-1', active: true })
  })
})
