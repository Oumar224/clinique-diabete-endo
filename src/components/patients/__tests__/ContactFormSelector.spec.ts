// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const {
  mockFetchDocumentTypesWithPricing,
  mockCreateDocumentWithActe,
  mockCheckContactExpired,
  mockFetchServices,
  mockGetEncounter,
  mockElMessage,
  mockElMessageBox,
} = vi.hoisted(() => ({
  mockFetchDocumentTypesWithPricing: vi.fn(),
  mockCreateDocumentWithActe: vi.fn(),
  mockCheckContactExpired: vi.fn(),
  mockFetchServices: vi.fn(),
  mockGetEncounter: vi.fn(),
  mockElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  mockElMessageBox: { alert: vi.fn(() => Promise.resolve()), confirm: vi.fn(() => Promise.resolve()) },
}))

vi.mock('element-plus', () => ({
  ElMessage: mockElMessage,
  ElMessageBox: mockElMessageBox,
}))

vi.mock('@/composables/useClinicalDocuments', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useClinicalDocuments: () => ({
      createDocumentWithActe: mockCreateDocumentWithActe,
      fetchDocumentTypesWithPricing: mockFetchDocumentTypesWithPricing,
      isContactExpired: vueRef(false),
      checkContactExpired: mockCheckContactExpired,
    }),
  }
})

vi.mock('@/composables/useMedicalServices', () => ({
  useMedicalServices: () => ({
    services: ref([
      { id: 1, name: 'Cardiologie' },
      { id: 2, name: 'Endocrinologie' },
      { id: 3, name: 'Médecine générale' },
    ]),
    fetchServices: mockFetchServices,
  }),
}))

vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({
    user: ref({ id: 7, nom: 'Doe', prenom: 'Jane' }),
  }),
}))

vi.mock('@/composables/useCurrencies', () => ({
  useCurrencies: () => ({
    formatCurrency: (amount: number) => `${amount} GNF`,
  }),
}))

vi.mock('@/composables/useEncounters', () => ({
  useEncounters: () => ({
    getEncounter: mockGetEncounter,
  }),
}))

import ContactFormSelector from '../ContactFormSelector.vue'

const SVC_CARDIO = 1
const SVC_ENDO = 2
const SVC_MED_GEN = 3

const CATALOG = [
  {
    id: 'dt-crc-cardio',
    code: 'CRC_CARDIO',
    label: 'CRC Cardio',
    formSchema: [],
    category: 'Consultation',
    isActive: true,
    contactTypes: ['consultation'],
    serviceIds: [SVC_CARDIO],
  },
  {
    id: 'dt-crc-endo',
    code: 'CRC_ENDO',
    label: 'CRC Endo',
    formSchema: [],
    category: 'Consultation',
    isActive: true,
    contactTypes: ['consultation'],
    serviceIds: [SVC_ENDO],
  },
  {
    id: 'dt-crh-endo',
    code: 'CRH_ENDO',
    label: 'CRH Endo',
    formSchema: [],
    category: 'Hospitalisation',
    isActive: true,
    contactTypes: ['hospitalisation'],
    serviceIds: [SVC_ENDO],
  },
  {
    id: 'dt-crc-medgen',
    code: 'CRC_MEDGEN',
    label: 'CRC Médecine générale',
    formSchema: [],
    category: 'Consultation',
    isActive: true,
    contactTypes: ['consultation'],
    serviceIds: [SVC_MED_GEN],
  },
  {
    id: 'dt-inactive',
    code: 'CRC_INACTIVE',
    label: 'CRC Inactif',
    formSchema: [],
    category: 'Consultation',
    isActive: false,
    contactTypes: ['consultation'],
    serviceIds: [SVC_CARDIO],
  },
]

const STUBS = {
  'el-select': {
    template: `
      <select class="el-select" :value="modelValue" @change="onChange">
        <slot />
      </select>
    `,
    props: ['modelValue', 'placeholder', 'filterable', 'clearable', 'style'],
    emits: ['update:modelValue', 'change'],
    methods: {
      onChange(event: Event) {
        const value = (event.target as HTMLSelectElement).value
        this.$emit('update:modelValue', value)
        this.$emit('change', value)
      },
    },
  },
  'el-option': {
    template: '<option class="el-option" :value="value">{{ label }}</option>',
    props: ['value', 'label'],
  },
  'el-button': {
    template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
    props: ['disabled', 'type', 'size', 'loading', 'text'],
    emits: ['click'],
  },
  'el-collapse': {
    template: '<div class="el-collapse"><slot /></div>',
    props: ['modelValue'],
    emits: ['update:modelValue'],
  },
  'el-collapse-item': {
    template: '<div class="el-collapse-item"><slot /></div>',
    props: ['name'],
  },
  'el-tag': {
    template: '<span class="el-tag"><slot /></span>',
    props: ['size', 'type', 'effect'],
  },
  'el-skeleton': {
    template: '<div class="el-skeleton" />',
    props: ['rows', 'animated'],
  },
  'el-empty': {
    template: '<div class="el-empty">{{ description }}</div>',
    props: ['description', 'imageSize'],
  },
}

function mountSelector(overrides: { contactId?: string; filterCodes?: string[] } = {}) {
  return mount(ContactFormSelector, {
    props: {
      contactId: overrides.contactId ?? '42',
      filterCodes: overrides.filterCodes,
    },
    global: { stubs: STUBS },
  })
}

describe('ContactFormSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchDocumentTypesWithPricing.mockResolvedValue(CATALOG)
    mockCheckContactExpired.mockResolvedValue(false)
    mockFetchServices.mockResolvedValue(undefined)
    mockCreateDocumentWithActe.mockResolvedValue({
      document: { id: 'doc-created' },
      acteId: undefined,
      prixUnitaire: undefined,
    })
    mockGetEncounter.mockResolvedValue({
      id: 42,
      contact_type: 'consultation',
      service_id: SVC_CARDIO,
    })
  })

  it('preselects the resolved type from the encounter (cardio consultation -> CRC_CARDIO)', async () => {
    const wrapper = mountSelector()
    await flushPromises()

    expect(mockGetEncounter).toHaveBeenCalledWith(42)
    expect(wrapper.vm.selectedTypeId).toBe('dt-crc-cardio')
    expect(wrapper.vm.resolvedDocumentType?.code).toBe('CRC_CARDIO')
    expect(wrapper.vm.selectedServiceId).toBe(SVC_CARDIO)
  })

  it('preselects CRH_ENDO for an endocrinology hospitalisation', async () => {
    mockGetEncounter.mockResolvedValue({
      id: 42,
      contact_type: 'hospitalisation',
      service_id: SVC_ENDO,
    })
    const wrapper = mountSelector()
    await flushPromises()

    expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')
    expect(wrapper.vm.resolvedDocumentType?.code).toBe('CRH_ENDO')
  })

  it('uses the care unit service when the encounter service is missing', async () => {
    mockGetEncounter.mockResolvedValue({
      id: 42,
      contact_type: 'hospitalisation',
      service_id: null,
      care_unit: { service_id: SVC_ENDO },
    })
    const wrapper = mountSelector()
    await flushPromises()

    expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')
    expect(wrapper.vm.selectedServiceId).toBe(SVC_ENDO)
  })

  it('does not preselect an arbitrary type for an unknown service', async () => {
    mockGetEncounter.mockResolvedValue({
      id: 42,
      contact_type: 'consultation',
      service_id: 999,
    })
    const wrapper = mountSelector()
    await flushPromises()

    expect(wrapper.vm.selectedTypeId).toBe('')
    expect(wrapper.vm.resolvedDocumentType).toBeNull()
  })

  it('filters out incompatible contact types and inactive document types', async () => {
    const wrapper = mountSelector()
    await flushPromises()

    const codes = wrapper.vm.filteredDocumentTypes.map((dt: any) => dt.code)
    expect(codes).toEqual(['CRC_CARDIO', 'CRC_ENDO', 'CRC_MEDGEN'])
    expect(codes).not.toContain('CRH_ENDO')
    expect(codes).not.toContain('CRC_INACTIVE')

    const options = wrapper.findAll('.el-select')[1].findAll('option')
    expect(options).toHaveLength(3)
  })

  it('allows the user to change the preselected type and preserves it across reloads', async () => {
    const wrapper = mountSelector()
    await flushPromises()
    expect(wrapper.vm.selectedTypeId).toBe('dt-crc-cardio')

    const typeSelect = wrapper.findAll('.el-select')[1]
    await typeSelect.setValue('dt-crc-endo')
    await flushPromises()
    expect(wrapper.vm.selectedTypeId).toBe('dt-crc-endo')

    await wrapper.vm.loadDocumentTypes()
    await flushPromises()
    expect(wrapper.vm.selectedTypeId).toBe('dt-crc-endo')
  })

  it('creates the resolved type when Créer is clicked without a manual choice', async () => {
    const wrapper = mountSelector()
    await flushPromises()

    const createBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Créer')
    expect(createBtn).toBeTruthy()
    await createBtn!.trigger('click')
    await flushPromises()

    expect(mockCreateDocumentWithActe).toHaveBeenCalledTimes(1)
    expect(mockCreateDocumentWithActe).toHaveBeenCalledWith(
      'dt-crc-cardio',
      '42',
      String(SVC_CARDIO),
      '7',
    )
    expect(wrapper.emitted('document-created')).toEqual([['doc-created']])
  })

  it('creates the user-changed type when Créer is clicked after changing selection', async () => {
    const wrapper = mountSelector()
    await flushPromises()

    const typeSelect = wrapper.findAll('.el-select')[1]
    await typeSelect.setValue('dt-crc-endo')
    await flushPromises()

    const createBtn = wrapper.findAll('button.el-button').find(b => b.text().trim() === 'Créer')
    await createBtn!.trigger('click')
    await flushPromises()

    expect(mockCreateDocumentWithActe).toHaveBeenCalledWith(
      'dt-crc-endo',
      '42',
      String(SVC_CARDIO),
      '7',
    )
  })

  it('lets catalog item buttons create an explicitly chosen type', async () => {
    const wrapper = mountSelector()
    await flushPromises()

    const medgenItem = wrapper.findAll('.contact-form-selector__item').find(item =>
      item.text().includes('CRC Médecine générale'),
    )
    expect(medgenItem).toBeTruthy()
    await medgenItem!.find('button').trigger('click')
    await flushPromises()

    expect(mockCreateDocumentWithActe).toHaveBeenCalledWith(
      'dt-crc-medgen',
      '42',
      String(SVC_CARDIO),
      '7',
    )
  })

  it('does not create anything when no type is selected or resolved', async () => {
    mockGetEncounter.mockResolvedValue({
      id: 42,
      contact_type: 'consultation',
      service_id: 999,
    })
    const wrapper = mountSelector()
    await flushPromises()

    await wrapper.vm.handleCreate()
    expect(mockCreateDocumentWithActe).not.toHaveBeenCalled()
  })

  it('respects filterCodes when resolving and filtering document types', async () => {
    const wrapper = mountSelector({ filterCodes: ['CRC_ENDO'] })
    await flushPromises()

    expect(wrapper.vm.selectedTypeId).toBe('')
    expect(wrapper.vm.filteredDocumentTypes.map((dt: any) => dt.code)).toEqual(['CRC_ENDO'])
  })

  it('re-detects encounter and resolved type when contactId changes', async () => {
    const wrapper = mountSelector()
    await flushPromises()
    expect(wrapper.vm.selectedTypeId).toBe('dt-crc-cardio')

    mockGetEncounter.mockResolvedValue({
      id: 43,
      contact_type: 'hospitalisation',
      service_id: SVC_ENDO,
    })
    await wrapper.setProps({ contactId: '43' })
    await flushPromises()

    expect(mockGetEncounter).toHaveBeenCalledWith(43)
    expect(wrapper.vm.selectedTypeId).toBe('dt-crh-endo')
  })
})
