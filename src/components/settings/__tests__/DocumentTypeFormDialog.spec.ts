// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const { mockConfirm, mockIpcInvoke } = vi.hoisted(() => ({
  mockConfirm: vi.fn(),
  mockIpcInvoke: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  ElMessageBox: { confirm: mockConfirm },
}))

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))

vi.mock('@/composables/useMedicalActs', async () => {
  const { ref } = await import('vue')
  return { useMedicalActs: () => ({ acts: ref([]), fetchActs: vi.fn().mockResolvedValue(undefined) }) }
})

vi.mock('@/composables/useMedicalServices', async () => {
  const { ref } = await import('vue')
  return { useMedicalServices: () => ({ services: ref([]), fetchServices: vi.fn().mockResolvedValue(undefined) }) }
})

import DocumentTypeFormDialog from '../DocumentTypeFormDialog.vue'

const slotStub = { template: '<div><slot /></div>' }

const EL_STUBS: Record<string, any> = {
  'el-dialog': {
    props: ['modelValue', 'title'],
    template: '<div class="el-dialog" v-if="modelValue"><slot /><slot name="footer" /></div>',
  },
  'el-form': {
    props: ['model', 'rules'],
    methods: {
      validate() {
        const rules = (this as any).rules ?? {}
        const model = (this as any).model ?? {}
        for (const [key, fieldRules] of Object.entries<any>(rules)) {
          if (fieldRules?.some((r: any) => r.required) && (model[key] == null || model[key] === '')) {
            return Promise.reject(new Error(`Champ requis: ${key}`))
          }
        }
        return Promise.resolve(true)
      },
      resetFields() {},
      clearValidate() {},
    },
    template: '<form class="el-form"><slot /></form>',
  },
  'el-form-item': {
    props: ['label', 'prop'],
    template: '<div class="el-form-item" :label="label" :prop="prop"><slot /></div>',
  },
  'el-row': slotStub,
  'el-col': slotStub,
  'el-input': {
    props: ['modelValue', 'type', 'placeholder'],
    emits: ['update:modelValue'],
    template: `<textarea v-if="type === 'textarea'" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />
      <input v-else :value="modelValue" :placeholder="placeholder" @input="$emit('update:modelValue', $event.target.value)" />`,
  },
  'el-select': {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>',
  },
  'el-option': { props: ['label', 'value'], template: '<option :value="value">{{ label }}</option>' },
  'el-button': {
    props: ['type', 'loading', 'disabled'],
    emits: ['click'],
    template: '<button :type="type" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  'el-tabs': slotStub,
  'el-tab-pane': {
    props: ['label', 'name'],
    template: '<div class="el-tab-pane" :data-name="name"><slot /></div>',
  },
  'el-tag': slotStub,
  'el-alert': slotStub,
  'el-empty': slotStub,
  'el-checkbox': slotStub,
  'el-switch': slotStub,
  'el-input-number': slotStub,
  'el-tooltip': slotStub,
  'el-divider': slotStub,
  'el-icon': slotStub,
}

function mountDialog() {
  return mount(DocumentTypeFormDialog, {
    global: { stubs: { ...EL_STUBS } },
    attachTo: document.body,
  })
}

const validRow = {
  id: 'dt-1',
  code: 'CONSULTATION_NOTE',
  label: 'Compte rendu de consultation',
  category: 'consultation',
  description: 'Description',
  acteIdDeclenche: null,
  contactTypes: ['consultation'],
  serviceIds: [1],
  formSchema: { version: 2, tabs: [] },
}

describe('DocumentTypeFormDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockImplementation((channel: string) => {
      if (channel === 'clinical-documents:get-types') return Promise.resolve([])
      return Promise.resolve(undefined)
    })
  })

  it('open() affiche le dialogue et le constructeur visuel avec les champs de base', async () => {
    const wrapper = mountDialog()
    expect(wrapper.find('.el-dialog').exists()).toBe(false)
    ;(wrapper.vm as any).open()
    await flushPromises()

    expect(wrapper.find('.el-dialog').exists()).toBe(true)
    expect(wrapper.find('[label="Code"]').exists()).toBe(true)
    expect(wrapper.find('[label="Libellé"]').exists()).toBe(true)
    expect(wrapper.find('[label="Catégorie"]').exists()).toBe(true)
    expect(wrapper.find('[label="Types de contact supportés"]').exists()).toBe(true)
    expect(wrapper.find('[label="Services associés"]').exists()).toBe(true)
    expect(wrapper.find('[data-name="visual"]').exists()).toBe(true)
    expect(wrapper.find('[data-name="json"]').exists()).toBe(true)
  })

  it('crée un type de document avec schéma v2 via IPC', async () => {
    const wrapper = mountDialog()
    ;(wrapper.vm as any).open()
    await flushPromises()

    await wrapper.find('[label="Code"] input').setValue('TEST_TYPE')
    await wrapper.find('[label="Libellé"] input').setValue('Type de test')
    await wrapper.find('[label="Catégorie"] select').setValue('consultation')

    const createBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Créer')
    expect(createBtn).toBeDefined()
    await createBtn!.trigger('click')
    await flushPromises()

    const createCall = mockIpcInvoke.mock.calls.find(c => c[0] === 'clinical-documents:create-type')
    expect(createCall).toBeDefined()
    expect(createCall![1]).toMatchObject({
      code: 'TEST_TYPE',
      label: 'Type de test',
      category: 'consultation',
      serviceIds: [],
      contactTypes: [],
      formSchema: expect.objectContaining({ version: 2 }),
    })
    expect(wrapper.emitted('saved')).toBeDefined()
    expect(wrapper.find('.el-dialog').exists()).toBe(false)
  })

  it('ne sauvegarde pas si les champs requis sont vides', async () => {
    const wrapper = mountDialog()
    ;(wrapper.vm as any).open()
    await flushPromises()

    const createBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Créer')
    await createBtn!.trigger('click')
    await flushPromises()

    expect(mockIpcInvoke.mock.calls.some(c => c[0] === 'clinical-documents:create-type')).toBe(false)
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('ouvre en mode édition et envoie update-type avec l’id', async () => {
    const wrapper = mountDialog()
    ;(wrapper.vm as any).open(validRow)
    await flushPromises()

    expect(wrapper.find('[label="Code"] input').element.value).toBe('CONSULTATION_NOTE')
    const saveBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Enregistrer')
    await saveBtn!.trigger('click')
    await flushPromises()

    const updateCall = mockIpcInvoke.mock.calls.find(c => c[0] === 'clinical-documents:update-type')
    expect(updateCall).toBeDefined()
    expect(updateCall![1]).toMatchObject({ id: 'dt-1', code: 'CONSULTATION_NOTE' })
    expect(wrapper.emitted('saved')).toBeDefined()
  })

  it('permet d’ajouter un onglet, un champ personnalisé et de choisir un héritage', async () => {
    const wrapper = mountDialog()
    ;(wrapper.vm as any).open()
    await flushPromises()

    const addTabBtn = wrapper.findAll('button').find(b => b.text().includes('Ajouter un onglet'))
    await addTabBtn!.trigger('click')
    expect(wrapper.findAll('.dctf__tab')).toHaveLength(1)

    const addCustomBtn = wrapper.findAll('button').find(b => b.text().includes('Ajouter un champ personnalisé'))
    await addCustomBtn!.trigger('click')
    expect(wrapper.findAll('.dctf__custom .dctf__field')).toHaveLength(1)

    // Le builder sérialise onglets + champs custom dans le schéma v2
    await wrapper.find('[label="Code"] input').setValue('CUSTOM_TYPE')
    await wrapper.find('[label="Libellé"] input').setValue('Type custom')
    await wrapper.find('[label="Catégorie"] select').setValue('consultation')
    const createBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Créer')
    await createBtn!.trigger('click')
    await flushPromises()
    const payload = mockIpcInvoke.mock.calls.find(c => c[0] === 'clinical-documents:create-type')![1]
    expect(payload.formSchema.version).toBe(2)
    expect(payload.formSchema.tabs).toHaveLength(1)
    expect(payload.formSchema.customFields).toHaveLength(1)
  })
})
