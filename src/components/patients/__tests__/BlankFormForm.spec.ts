// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import BlankFormForm from '../BlankFormForm.vue'

const stubs = {
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type', 'loading'], emits: ['click'] },
  'el-tag': { template: '<span class="el-tag"><slot /></span>' },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
  'el-message-box': { template: '<div />' },
  'DynamicFormRenderer': {
    name: 'DynamicFormRenderer',
    template: '<div class="dynamic-form-stub" />',
    props: ['schema', 'modelValue', 'disabled'],
    emits: ['update:modelValue'],
    methods: { validate: () => Promise.resolve(true), resetValidation: () => {} },
  },
}

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: { value: { id: 7, nom: 'Doe', prenom: 'John' } },
    age: { value: 45 },
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn(() => Promise.resolve()) },
}))

const template = {
  id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
  category: 'lettre' as const, active: true,
  createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  formSchema: {
    sections: [
      { key: 'identite', title: 'Identité', fields: [
        { key: 'nom', label: 'Nom', type: 'text' as const, required: true },
        { key: 'prenom', label: 'Prénom', type: 'text' as const },
        { key: 'age', label: 'âge', type: 'number' as const },
        { key: 'date', label: 'Date', type: 'date' as const },
        { key: 'motifs', label: 'Motif(s)', type: 'textarea' as const, required: true },
      ] },
    ],
  },
}

const failingValidationStubs = {
  ...stubs,
  DynamicFormRenderer: {
    ...stubs.DynamicFormRenderer,
    methods: { validate: () => Promise.resolve(false), resetValidation: () => {} },
  },
}

const insulinTemplate = {
  id: 'tpl-ins', code: 'protocole-insuline-lente', label: 'Protocole LENTE',
  category: 'protocole' as const, active: true,
  createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  formSchema: {
    sections: [
      { key: 'identite', title: 'Identité', fields: [
        { key: 'typeInsuline', label: 'Type d’insuline', type: 'select' as const, defaultValue: 'LENTE' },
        { key: 'date', label: 'Date', type: 'date' as const },
      ] },
    ],
  },
}

describe('BlankFormForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(ElMessageBox.confirm).mockResolvedValue(undefined as any)
  })

  it('prefills identity and today’s date for a new draft', () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    expect(wrapper.vm.formData).toMatchObject({
      nom: 'Doe', prenom: 'John', age: 45,
    })
    expect(wrapper.vm.formData.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(wrapper.vm.formData.motifs).toBeUndefined()
  })

  it('prefills identity and today’s date for a new blank draft document', () => {
    const wrapper = mount(BlankFormForm, {
      props: {
        document: { id: 'doc-1', formData: {}, status: 'draft' } as any,
        template, readonly: false,
      },
      global: { stubs },
    })
    expect(wrapper.vm.formData).toMatchObject({
      nom: 'Doe', prenom: 'John', age: 45,
    })
    expect(wrapper.vm.formData.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(wrapper.vm.formData.motifs).toBeUndefined()
  })

  it('does not overwrite stored values with prefill', () => {
    const wrapper = mount(BlankFormForm, {
      props: {
        document: { id: 'doc-1', formData: { nom: 'Stored' }, status: 'draft' } as any,
        template, readonly: false,
      },
      global: { stubs },
    })
    expect(wrapper.vm.formData.nom).toBe('Stored')
  })

  it('renders one renderer per section and hides edit actions when signed', () => {
    const wrapper = mount(BlankFormForm, {
      props: {
        document: { id: 'doc-1', formData: { nom: 'Doe', age: 45, motifs: 'Avis' }, status: 'signed' } as any,
        template, readonly: true,
      },
      global: { stubs },
    })
    expect(wrapper.findAll('.dynamic-form-stub')).toHaveLength(1)
    const labels = wrapper.findAll('button.el-button').map((b) => b.text())
    expect(labels).toContain('Aperçu PDF')
    expect(labels).toContain('Télécharger PDF')
    expect(labels).not.toContain('Enregistrer le brouillon')
    expect(labels).not.toContain('Signer')
  })

  it('emits save with the current form data', async () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    await wrapper.vm.handleSave()
    expect(wrapper.emitted('save')![0][0]).toMatchObject({ nom: 'Doe' })
  })

  it('does not reset in-progress edits on nested prop mutations', async () => {
    const doc = { id: 'doc-1', formData: { nom: 'Doe', motifs: 'Avis' }, status: 'draft' } as any
    const localTemplate = JSON.parse(JSON.stringify(template))
    const wrapper = mount(BlankFormForm, {
      props: { document: doc, template: localTemplate, readonly: false },
      global: { stubs },
    })
    wrapper.vm.formData.motifs = 'user typed'
    doc.formData.motifs = 'backend noise'
    localTemplate.formSchema.sections[0].fields[0].label = 'Nom modifié'
    await nextTick()
    await wrapper.setProps({ template: localTemplate })
    expect(wrapper.vm.formData.motifs).toBe('user typed')
  })

  it('renders typeInsuline as inert static text for insulin protocols', () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template: insulinTemplate, readonly: false },
      global: { stubs },
    })
    const schema = wrapper.findComponent({ name: 'DynamicFormRenderer' }).props('schema') as Array<{
      key: string
      type: string
      text?: string
    }>
    const field = schema.find((f) => f.key === 'typeInsuline')
    expect(field?.type).toBe('static')
    expect(field?.text).toBe('Type d’insuline : LENTE')
    expect(wrapper.vm.formData.typeInsuline).toBe('LENTE')
  })

  it('saves a partial draft even when validation fails', async () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs: failingValidationStubs },
    })
    await wrapper.vm.handleSave()
    expect(wrapper.emitted('save')![0][0]).toMatchObject({ nom: 'Doe' })
    expect(ElMessage.warning).not.toHaveBeenCalled()
  })

  it('does not emit sign or confirm when validation fails on sign', async () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs: failingValidationStubs },
    })
    await wrapper.vm.handleSign()
    expect(ElMessage.warning).toHaveBeenCalledWith('Veuillez corriger les champs requis avant de signer.')
    expect(ElMessageBox.confirm).not.toHaveBeenCalled()
    expect(wrapper.emitted('sign')).toBeUndefined()
  })

  it('emits only sign with the form data when the signature confirmation is accepted', async () => {
    vi.mocked(ElMessageBox.confirm).mockResolvedValueOnce(undefined as any)
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    await wrapper.vm.handleSign()
    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('sign')).toHaveLength(1)
    expect(wrapper.emitted('sign')![0][0]).toMatchObject({ nom: 'Doe' })
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('emits nothing when the signature confirmation is cancelled', async () => {
    vi.mocked(ElMessageBox.confirm).mockRejectedValueOnce(new Error('cancelled'))
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    await wrapper.vm.handleSign()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.emitted('sign')).toBeUndefined()
  })

  it('blocks a second submit until the parent acknowledges the document', async () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    await wrapper.vm.handleSave()
    expect(wrapper.emitted('save')).toHaveLength(1)
    expect(wrapper.vm.saving).toBe(true)
    await wrapper.vm.handleSave()
    expect(wrapper.emitted('save')).toHaveLength(1)
    await wrapper.setProps({
      document: { id: 'doc-2', formData: { nom: 'Doe' }, status: 'draft' } as any,
    })
    expect(wrapper.vm.saving).toBe(false)
  })
})
