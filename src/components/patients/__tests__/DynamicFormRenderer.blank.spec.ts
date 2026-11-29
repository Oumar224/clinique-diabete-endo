// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DynamicFormRenderer from '../DynamicFormRenderer.vue'

vi.mock('element-plus', () => ({
  ElForm: {
    template: '<form class="el-form"><slot /></form>',
    methods: { validate: (cb: any) => cb(true), clearValidate: () => {} },
  },
}))

const stubs = {
  'el-form': { template: '<form class="el-form"><slot /></form>', methods: { validate: (cb: any) => cb(true), clearValidate: () => {} } },
  'el-row': { template: '<div class="el-row"><slot /></div>' },
  'el-col': { template: '<div class="el-col"><slot /></div>' },
  'el-form-item': { template: '<div class="el-form-item"><span class="label">{{ label }}</span><slot /></div>', props: ['label', 'required', 'prop', 'rules'] },
  'el-input': { template: '<input class="el-input" />' },
  'el-input-number': { template: '<input class="el-input-number" />' },
  'el-date-picker': { template: '<input class="el-date-picker" />' },
  'el-select': { template: '<select class="el-select"><slot /></select>' },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-radio-group': { template: '<div class="el-radio-group"><slot /></div>' },
  'el-radio': { template: '<span class="el-radio"><slot /></span>' },
  'el-checkbox-group': { template: '<div class="el-checkbox-group"><slot /></div>' },
  'el-checkbox': { template: '<span class="el-checkbox"><slot /></span>' },
  'el-button': { template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>', emits: ['click'] },
  'RichTextEditor': { template: '<textarea class="rich-text-editor" />' },
  'DynamicFormRenderer': {
    name: 'DynamicFormRenderer',
    template: '<div class="nested-renderer" />',
    props: ['schema', 'modelValue', 'disabled'],
    emits: ['update:modelValue'],
  },
}

function lastPayload(wrapper: any): Record<string, any> {
  const events = wrapper.emitted('update:modelValue') as any[][]
  return events[events.length - 1][0]
}

describe('DynamicFormRenderer blank-form fields', () => {
  it('renders static text verbatim', () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{ key: 'note', label: 'Consigne', type: 'static', text: "Boire beaucoup d'eau et consulter" }],
        modelValue: {},
      },
      global: { stubs },
    })
    expect(wrapper.find('.dynamic-form__static').text()).toBe("Boire beaucoup d'eau et consulter")
  })

  it('adds a repeatable row seeded with sub-field defaults', async () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{
          key: 'medicaments', label: 'Médicaments', type: 'repeatable',
          fields: [{ key: 'dosage', label: 'Dosage', type: 'text', defaultValue: '1 cp' }],
        }],
        modelValue: {},
      },
      global: { stubs },
    })
    const add = wrapper.findAll('button.el-button').find((b) => b.text() === 'Ajouter')!
    await add.trigger('click')
    expect(wrapper.emitted('update:modelValue')![0][0]).toEqual({
      medicaments: [{ dosage: '1 cp' }],
    })
  })

  it('does not offer add/remove buttons when disabled', () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{ key: 'medicaments', label: 'Médicaments', type: 'repeatable', fields: [] }],
        modelValue: {},
        disabled: true,
      },
      global: { stubs },
    })
    expect(wrapper.findAll('button.el-button')).toHaveLength(0)
  })

  it('omits the form-item label for static fields', () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{ key: 'note', label: 'Consigne', type: 'static', text: "Boire beaucoup d'eau et consulter" }],
        modelValue: {},
      },
      global: { stubs },
    })
    expect(wrapper.find('.label').text()).toBe('')
    expect(wrapper.find('.dynamic-form__static').text()).toBe("Boire beaucoup d'eau et consulter")
  })

  it('initializes a missing checkbox field with an array model', async () => {
    const schema = [{ key: 'symptoms', label: 'Symptômes', type: 'checkbox' as const }]
    const wrapper = mount(DynamicFormRenderer, {
      props: { schema, modelValue: {} },
      global: { stubs },
    })
    await wrapper.setProps({ modelValue: { other: 1 } })
    const payload = lastPayload(wrapper)
    expect(Array.isArray(payload.symptoms)).toBe(true)
    expect(payload.symptoms).toEqual([])
  })

  it('preserves a pre-existing checkbox array value', async () => {
    const schema = [{ key: 'symptoms', label: 'Symptômes', type: 'checkbox' as const }]
    const existing = ['fever']
    const wrapper = mount(DynamicFormRenderer, {
      props: { schema, modelValue: { symptoms: existing } },
      global: { stubs },
    })
    await wrapper.setProps({ modelValue: { symptoms: existing, other: 1 } })
    const payload = lastPayload(wrapper)
    expect(Array.isArray(payload.symptoms)).toBe(true)
    expect(payload.symptoms).toEqual(existing)
  })

  it('drops stale checkbox values when the parent resets the model', async () => {
    const schema = [{ key: 'symptoms', label: 'Symptômes', type: 'checkbox' as const }]
    const wrapper = mount(DynamicFormRenderer, {
      props: { schema, modelValue: { symptoms: ['fever'] } },
      global: { stubs },
    })
    await wrapper.setProps({ modelValue: {} })
    expect(lastPayload(wrapper).symptoms).toEqual([])
  })

  it('does not emit-loop when the parent mirrors the emitted model back', async () => {
    const schema = [{ key: 'symptoms', label: 'Symptômes', type: 'checkbox' as const }]
    const wrapper = mount(DynamicFormRenderer, {
      props: { schema, modelValue: { symptoms: ['fever'] } },
      global: { stubs },
    })
    await wrapper.setProps({ modelValue: {} })
    const countAfterReset = wrapper.emitted('update:modelValue')!.length
    const mirrored = { ...lastPayload(wrapper) }
    await wrapper.setProps({ modelValue: mirrored })
    expect(wrapper.emitted('update:modelValue')!.length).toBe(countAfterReset)
  })

  it('merges nested row updates and removes rows', async () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{
          key: 'medicaments', label: 'Médicaments', type: 'repeatable',
          fields: [
            { key: 'dosage', label: 'Dosage', type: 'text', defaultValue: '1 cp' },
            { key: 'frequency', label: 'Fréquence', type: 'text' },
          ],
        }],
        modelValue: {},
      },
      global: { stubs },
    })
    const add = wrapper.findAll('button.el-button').find((b) => b.text() === 'Ajouter')!
    await add.trigger('click')
    expect(lastPayload(wrapper).medicaments).toEqual([{ dosage: '1 cp' }])

    const nested = wrapper.findComponent('.nested-renderer')
    expect(nested.exists()).toBe(true)
    nested.vm.$emit('update:modelValue', { frequency: 'matin' })
    await nextTick()
    expect(lastPayload(wrapper).medicaments).toEqual([
      { dosage: '1 cp', frequency: 'matin' },
    ])

    const remove = wrapper.findAll('button.el-button').find((b) => b.text() === 'Supprimer')!
    await remove.trigger('click')
    expect(lastPayload(wrapper).medicaments).toEqual([])
  })
})
