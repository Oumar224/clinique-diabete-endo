// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsView from '../SettingsView.vue'

const childTabs = [
  'SitesTab',
  'ServicesTab',
  'CareUnitsTab',
  'SpecialtiesTab',
  'FonctionsTab',
  'LocalitesTab',
  'TarifsTab',
  'IdentityTab',
  'AttachmentTypesTab',
  'SystemTab',
]

const stubs: Record<string, any> = {
  'el-tabs': {
    template: '<div class="el-tabs"><slot /></div>',
    props: ['modelValue'],
    emits: ['update:modelValue'],
  },
  'el-tab-pane': {
    template: '<section class="el-tab-pane" :data-name="name"><slot name="label" /><slot /></section>',
    props: ['label', 'name', 'lazy'],
  },
  'BlankFormTemplateManager': {
    name: 'BlankFormTemplateManager',
    template: '<div data-test="blank-form-template-manager" />',
  },
}

for (const name of childTabs) {
  stubs[name] = { name, template: `<div data-test="${name.toLowerCase()}" />` }
}

describe('SettingsView', () => {
  it('renders the template manager in the « Formulaires Vierges » tab', () => {
    const wrapper = mount(SettingsView, { global: { stubs } })

    const pane = wrapper.find('[data-name="blank-form-templates"]')
    expect(pane.exists()).toBe(true)
    expect(pane.text()).toContain('Formulaires Vierges')
    expect(pane.find('[data-test="blank-form-template-manager"]').exists()).toBe(true)
  })
})
