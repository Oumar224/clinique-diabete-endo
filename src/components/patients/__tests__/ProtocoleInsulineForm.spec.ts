// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('element-plus', () => ({
  ElMessage: { warning: vi.fn(), success: vi.fn(), error: vi.fn() },
  ElMessageBox: { confirm: vi.fn().mockResolvedValue(true) },
}))

vi.mock('@element-plus/icons-vue', () => ({
  Edit: { name: 'Edit', template: '<span class="edit-icon" />' },
  Check: { name: 'Check', template: '<span class="check-icon" />' },
}))

import ProtocoleInsulineForm from '../ProtocoleInsulineForm.vue'

const STUBS: Record<string, any> = {
  'el-tabs': {
    template: '<div class="el-tabs" :data-type="type"><slot /></div>',
    props: ['modelValue', 'type'],
  },
  'el-tab-pane': {
    template: '<div class="el-tab-pane" :data-name="name"><div class="tab-head"><slot name="label" /></div><slot /></div>',
    props: ['name'],
  },
  'el-form': { template: '<form class="el-form"><slot /></form>', props: ['labelPosition'] },
  'el-form-item': { template: '<div class="el-form-item"><label v-if="label">{{ label }}</label><slot /></div>', props: ['label'] },
  'el-row': { template: '<div class="el-row"><slot /></div>', props: ['gutter'] },
  'el-col': { template: '<div class="el-col"><slot /></div>', props: ['span'] },
  'el-select': {
    name: 'ElSelect',
    props: ['modelValue', 'disabled', 'placeholder'],
    emits: ['update:modelValue', 'change'],
    template: '<select class="el-select" :value="modelValue" :disabled="disabled" @change="onChange"><slot /></select>',
    methods: {
      onChange(e: Event) {
        const value = (e.target as HTMLSelectElement).value
        this.$emit('update:modelValue', value)
        this.$emit('change', value)
      },
    },
  },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['label', 'value'] },
  'el-input-number': {
    props: ['modelValue', 'disabled', 'size'],
    emits: ['update:modelValue'],
    template: `<input type="number" class="el-input-number" :value="modelValue" :disabled="disabled" @input="$emit('update:modelValue', $event.target.value === '' ? null : Number($event.target.value))" />`,
  },
  'el-input': {
    props: ['modelValue', 'disabled', 'size'],
    emits: ['update:modelValue'],
    template: `<input class="el-input" :value="modelValue" :disabled="disabled" @input="$emit('update:modelValue', $event.target.value)" />`,
  },
  'el-button': {
    props: ['disabled', 'type', 'size', 'text', 'circle'],
    emits: ['click'],
    template: `<button class="el-button" :disabled="disabled" @click="$emit('click', $event)"><slot /></button>`,
  },
  'el-icon': { template: '<span class="el-icon"><slot /></span>' },
  'el-tag': { template: '<span class="el-tag"><slot /></span>', props: ['type', 'size', 'effect'] },
  HtmlPreviewDialog: { name: 'HtmlPreviewDialog', template: '<div class="html-preview-dialog-stub" />', methods: { open: vi.fn() } },
}

function mountForm(modelValue: Record<string, any> = {}, readonly = false) {
  return mount(ProtocoleInsulineForm, {
    props: {
      modelValue,
      readonly,
      contactId: '1',
      contactDisplay: 'DIANE oumar',
      documentId: 'doc-1',
    },
    global: { stubs: STUBS },
  })
}

describe('ProtocoleInsulineForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('utilise une barre el-tabs CRH avec les sections existantes comme onglets', () => {
    const wrapper = mountForm({})
    const tabs = wrapper.find('.el-tabs')
    expect(tabs.exists()).toBe(true)
    expect(tabs.attributes('data-type')).toBe('border-card')
    const panes = wrapper.findAll('.el-tab-pane')
    expect(panes.map(p => p.find('.tab-head').text())).toEqual([
      'Choix du protocole',
      'Grille d’ajustement',
    ])
    expect(wrapper.findComponent({ name: 'DocumentSectionNav' }).exists()).toBe(false)
  })

  it('affiche les 4 types et les champs Insulatard pour un protocole semi-lent, sans date ni consignes statiques', () => {
    const wrapper = mountForm({})
    const options = wrapper.findAll('option').map(o => o.text())
    expect(options).toEqual(expect.arrayContaining([
      'SEMI-LENTE', 'LENTE', 'FEMME ENCEINTE - LENTE', 'FEMME ENCEINTE - SEMI-LENTE',
    ]))
    expect(wrapper.text()).toContain('Insulatard du matin')
    expect(wrapper.text()).toContain('Insulatard du soir')
    expect(wrapper.find('.protocole-slow-type-select').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Date')
    expect(wrapper.text()).not.toContain('Consignes')
    expect(wrapper.text()).not.toContain('Boire beaucoup d’eau et consulter')
  })

  it('pour LENTE : affiche Type et Période, puis le champ de dose UI quand la période est choisie', async () => {
    const wrapper = mountForm({ typeInsuline: 'LENTE' })
    expect(wrapper.find('.protocole-slow-type-select').exists()).toBe(true)
    expect(wrapper.find('.protocole-periode-select').exists()).toBe(true)
    expect(wrapper.find('.protocole-dose-input').exists()).toBe(false)

    await wrapper.find('.protocole-slow-type-select').setValue('Lantus')
    await wrapper.find('.protocole-periode-select').setValue('matin')
    await nextTick()
    expect(wrapper.find('.protocole-dose-input').exists()).toBe(true)
    expect(wrapper.text()).toContain('UI')
    expect(wrapper.text()).toContain('Dose du Matin (UI)')
  })

  it('utilise les intervalles femme enceinte pour FEMME ENCEINTE - LENTE', () => {
    const wrapper = mountForm({ typeInsuline: 'FEMME ENCEINTE - LENTE' })
    const labels = wrapper.findAll('.protocole-range-label').map(l => l.text())
    expect(labels.slice(0, 2)).toEqual(['<0,60', '0,60–0,94'])
  })

  it('modifie un intervalle à gauche et répercute la valeur sur les 3 libellés des repas', async () => {
    const wrapper = mountForm({ typeInsuline: 'LENTE' })
    await wrapper.find('.protocole-range-btn').trigger('click')
    const input = wrapper.find('.protocole-range-edit-input')
    expect(input.exists()).toBe(true)
    await input.setValue('0,75–1,00')
    await nextTick()
    const labels = wrapper.findAll('.protocole-cell-label').slice(0, 3).map(l => l.text())
    expect(labels).toEqual([
      '0,75–1,00 — Petit-déjeuner',
      '0,75–1,00 — Déjeuner',
      '0,75–1,00 — Dîner',
    ])
    const emitted = wrapper.emitted('update:modelValue') as any[]
    expect(emitted.length).toBeGreaterThan(0)
    expect(emitted[emitted.length - 1][0].rangeLabels[0]).toBe('0,75–1,00')
  })
})
