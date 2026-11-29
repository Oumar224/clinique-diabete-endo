// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import TemplatePickerDialog from '../TemplatePickerDialog.vue'

const stubs = {
  'el-dialog': {
    template: '<div v-if="modelValue" class="el-dialog"><div class="el-dialog__header">{{ title }}<slot name="header" /></div><div class="el-dialog__body"><slot /></div><div v-if="$slots.footer" class="el-dialog__footer"><slot name="footer" /></div></div>',
    props: ['modelValue', 'title', 'width'],
  },
  'el-input': { template: '<input class="el-input" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'placeholder'], emits: ['update:modelValue'] },
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type'], emits: ['click'] },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
}

const templates = [
  { id: '1', code: 'fiche-pratique-hdj', label: 'Fiche pratique HDJ', description: 'Fiche HDJ', category: 'fiche' },
  { id: '2', code: 'ordo-groupes', label: 'Ordonnance groupés', description: 'Ordonnance', category: 'ordonnance' },
  { id: '3', code: 'protocole-insuline-lente', label: 'Protocole LENTE', description: 'Insuline', category: 'protocole' },
]

describe('TemplatePickerDialog', () => {
  it('groups active templates by category', () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    expect(wrapper.text()).toContain('Fiche pratique HDJ')
    expect(wrapper.text()).toContain('Ordonnance groupés')
    expect(wrapper.findAll('.cde-template-picker__group')).toHaveLength(3)
  })

  it('emits select with the template code when a card is clicked', async () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    await wrapper.find('.cde-template-picker__card').trigger('click')
    expect(wrapper.emitted('select')![0][0]).toBe('fiche-pratique-hdj')
  })

  it('emits update:visible false on Annuler', async () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    const cancel = wrapper.findAll('button.el-button').find((b) => b.text() === 'Annuler')!
    await cancel.trigger('click')
    expect(wrapper.emitted('update:visible')![0][0]).toBe(false)
  })
})
