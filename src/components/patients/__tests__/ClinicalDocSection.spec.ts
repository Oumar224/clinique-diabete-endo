// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import type { FormFieldSchema } from '@/composables/useClinicalDocuments'

// ─── Mocks ───────────────────────────────────────────────────────

const { mockRendererValidate, mockSectionOpen } = vi.hoisted(() => ({
  mockRendererValidate: vi.fn(),
  mockSectionOpen: vi.fn(),
}))

const DynamicFormRendererStub = {
  name: 'DynamicFormRenderer',
  template: '<div class="dynamic-form-renderer-stub" />',
  props: ['schema', 'modelValue', 'disabled'],
  emits: ['update:modelValue'],
  methods: { validate: mockRendererValidate, resetValidation: vi.fn() },
}

const StagedCollapsibleSectionStub = {
  name: 'StagedCollapsibleSection',
  template: '<div class="staged-collapsible-stub"><slot :draft="draft" :dirty="false" /></div>',
  props: ['title', 'keys', 'modelValue', 'readonly', 'defaultOpen'],
  emits: ['save', 'cancel'],
  computed: {
    draft(): Record<string, any> {
      const out: Record<string, any> = {}
      for (const key of this.keys) out[key] = this.modelValue?.[key] ?? ''
      return out
    },
  },
  methods: { open: mockSectionOpen },
}

const FormPreviewStub = {
  name: 'FormPreview',
  template: '<div class="form-preview-stub" />',
  props: ['title', 'fields', 'variant', 'emptyText', 'hideHeader', 'deletable'],
  emits: ['edit', 'delete'],
}

import ClinicalDocSection from '../ClinicalDocSection.vue'

// ─── Fixtures ────────────────────────────────────────────────────

const fields: FormFieldSchema[] = [
  { key: 'typeInsuline', label: "Type d'insuline", type: 'select', options: [{ label: 'LENTE', value: 'LENTE' }] },
  { key: 'consignes', label: 'Consignes', type: 'static', text: 'Respecter les horaires de repas.' },
  { key: 'date', label: 'Date', type: 'date' },
]

const modelValue = {
  typeInsuline: 'LENTE',
  date: '2024-06-15',
  autreChamp: 'hors section',
}

function createWrapper(props: Record<string, any> = {}) {
  return mount(ClinicalDocSection, {
    props: {
      label: 'Identité',
      keys: ['typeInsuline', 'consignes', 'date'],
      fields,
      modelValue,
      readonly: false,
      defaultOpen: false,
      ...props,
    },
    global: {
      stubs: {
        DynamicFormRenderer: DynamicFormRendererStub,
        StagedCollapsibleSection: StagedCollapsibleSectionStub,
        FormPreview: FormPreviewStub,
      },
    },
  })
}

// ─── Tests ───────────────────────────────────────────────────────

describe('ClinicalDocSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRendererValidate.mockResolvedValue(true)
    mockSectionOpen.mockClear()
  })

  it('renders a collapsible section with its fields', () => {
    const wrapper = createWrapper()
    const section = wrapper.findComponent(StagedCollapsibleSectionStub)
    expect(section.props('title')).toBe('Identité')
    expect(section.props('keys')).toEqual(['typeInsuline', 'consignes', 'date'])
    const renderer = wrapper.findComponent(DynamicFormRendererStub)
    expect(renderer.props('schema')).toEqual(fields)
  })

  it('forwards readonly to the collapsible and the renderer', () => {
    const wrapper = createWrapper({ readonly: true })
    expect(wrapper.findComponent(StagedCollapsibleSectionStub).props('readonly')).toBe(true)
    expect(wrapper.findComponent(DynamicFormRendererStub).props('disabled')).toBe(true)
  })

  it('shows a formatted inline preview (dates FR, inertes text excluded)', () => {
    const wrapper = createWrapper()
    const preview = wrapper.findComponent(FormPreviewStub)
    expect(preview.props('title')).toBe('Identité')
    expect(preview.props('variant')).toBe('compact')
    expect(preview.props('fields')).toEqual([
      { label: "Type d'insuline", value: 'LENTE', key: 'typeInsuline' },
      { label: 'Date', value: '15/06/2024', key: 'date' },
    ])
  })

  it('formats booleans and repeatable values in the preview', () => {
    const wrapper = createWrapper({
      fields: [
        { key: 'aJeun', label: 'À jeun', type: 'checkbox' },
        { key: 'medicaments', label: 'Médicaments', type: 'repeatable', fields: [] },
      ],
      keys: ['aJeun', 'medicaments'],
      modelValue: {
        aJeun: true,
        medicaments: [{ nom: 'Metformine', dose: '850mg' }, { nom: 'Insuline' }],
      },
    })
    const preview = wrapper.findComponent(FormPreviewStub)
    expect(preview.props('fields')).toEqual([
      { label: 'À jeun', value: 'Oui', key: 'aJeun' },
      { label: 'Médicaments', value: 'nom: Metformine, dose: 850mg · nom: Insuline', key: 'medicaments' },
    ])
  })

  it('opens the section when the inline preview asks to edit', async () => {
    const wrapper = createWrapper()
    await wrapper.findComponent(FormPreviewStub).vm.$emit('edit', 'date')
    expect(mockSectionOpen).toHaveBeenCalled()
  })

  it('passes the section draft (only its own keys) to the renderer', () => {
    const wrapper = createWrapper()
    const renderer = wrapper.findComponent(DynamicFormRendererStub)
    expect(renderer.props('modelValue')).toEqual({
      typeInsuline: 'LENTE',
      consignes: '',
      date: '2024-06-15',
    })
  })

  it('renders inert sections as notices (no collapsible, no preview)', () => {
    const wrapper = createWrapper({
      inert: true,
      fields: [{ key: 'reglesStatiques', label: 'Règles', type: 'static', text: 'Ne jamais doubler une dose.' }],
    })
    expect(wrapper.findComponent(StagedCollapsibleSectionStub).exists()).toBe(false)
    expect(wrapper.findComponent(FormPreviewStub).exists()).toBe(false)
    const renderer = wrapper.findComponent(DynamicFormRendererStub)
    expect(renderer.exists()).toBe(true)
    expect(renderer.props('schema')).toHaveLength(1)
  })

  it('delegates validation to the renderer', async () => {
    const wrapper = createWrapper()
    mockRendererValidate.mockResolvedValue(false)
    expect(await wrapper.vm.validate()).toBe(false)
    expect(mockRendererValidate).toHaveBeenCalled()
  })

  it('resets the renderer validation state', () => {
    const wrapper = createWrapper()
    wrapper.vm.resetValidation()
    expect(DynamicFormRendererStub.methods.resetValidation).toHaveBeenCalled()
  })
})