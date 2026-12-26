// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AdministrativeDocumentForm from '../AdministrativeDocumentForm.vue'

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))

const stubs = {
  'el-select': {
    template: '<select class="el-select" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value); $emit(\'change\', $event.target.value)"><slot /></select>',
    props: ['modelValue', 'placeholder', 'filterable', 'allowCreate', 'defaultFirstOption'],
    emits: ['update:modelValue', 'change'],
  },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-button': { template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>', emits: ['click'] },
  'RichTextEditor': {
    name: 'RichTextEditor',
    template: '<textarea class="rich-stub" :value="modelValue" :readonly="readonly" @input="$emit(\'update:modelValue\', $event.target.value)"></textarea>',
    props: ['modelValue', 'readonly', 'rows'],
    emits: ['update:modelValue'],
  },
}

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    documentNumber: 'DV-0001',
    typeCode: 'attestation',
    typeLabel: 'Attestation',
    subject: 'Attestation de suivi',
    bodyHtml: '<p>Bonjour</p>',
    status: 'draft',
    signedAt: null,
    createdBy: 'user-1',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  } as any
}

const types = [
  { id: 't1', code: 'attestation', label: 'Attestation', active: true, sortOrder: 1 },
  { id: 't2', code: 'certificat', label: 'Certificat', active: true, sortOrder: 2 },
]

describe('AdministrativeDocumentForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('emits the save payload with subject, type code and HTML body', async () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc(), types, readonly: false },
      global: { stubs },
    })
    await nextTick()

    wrapper.vm.localSubject = 'Attestation modifiée'
    wrapper.vm.localBodyHtml = '<p>Nouveau contenu</p>'
    await nextTick()

    const saveButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Enregistrer le brouillon')!
    await saveButton.trigger('click')

    expect(wrapper.emitted('save')).toEqual([[{ subject: 'Attestation modifiée', typeCode: 'attestation', bodyHtml: '<p>Nouveau contenu</p>' }]])
  })

  it('keeps the type code when a known label is selected and clears it for free text', async () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc({ typeCode: null, subject: '' }), types, readonly: false },
      global: { stubs },
    })
    await nextTick()

    wrapper.vm.onSubjectChange('Certificat')
    expect(wrapper.vm.localTypeCode).toBe('certificat')

    wrapper.vm.onSubjectChange('Objet saisi librement')
    expect(wrapper.vm.localTypeCode).toBeNull()
  })

  it('offers an explicit "Autre" option in the subject select', () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc({ typeCode: null, subject: '' }), types, readonly: false },
      global: { stubs },
    })

    const options = wrapper.findAll('option').map((o) => o.text())
    expect(options).toContain('Autre')
  })

  it('clears the type code and the subject when "Autre" is selected so a free subject can be typed', async () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc(), types, readonly: false },
      global: { stubs },
    })
    await nextTick()

    // Via l'évènement du select (comme un vrai utilisateur).
    await wrapper.find('select.el-select').setValue('__autre__')
    expect(wrapper.vm.localTypeCode).toBeNull()
    expect(wrapper.vm.localSubject).toBe('')

    // La sauvegarde n'embarque jamais le libellé « Autre ».
    wrapper.vm.localSubject = 'Objet libre saisi'
    wrapper.vm.localBodyHtml = '<p>Contenu</p>'
    const saveButton = wrapper.findAll('button.el-button').find((b) => b.text() === 'Enregistrer le brouillon')!
    await saveButton.trigger('click')

    expect(wrapper.emitted('save')).toEqual([[{ subject: 'Objet libre saisi', typeCode: null, bodyHtml: '<p>Contenu</p>' }]])
  })

  it('keeps the label → type code mapping after "Autre" was selected', async () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc({ typeCode: null, subject: '' }), types, readonly: false },
      global: { stubs },
    })
    await nextTick()

    wrapper.vm.onSubjectChange('__autre__')
    expect(wrapper.vm.localTypeCode).toBeNull()

    wrapper.vm.onSubjectChange('Attestation')
    expect(wrapper.vm.localTypeCode).toBe('attestation')
    expect(wrapper.vm.localSubject).toBe('')
  })

  it('offers save, preview and sign for a draft', () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc(), types, readonly: false },
      global: { stubs },
    })
    const labels = wrapper.findAll('button.el-button').map((b) => b.text())
    expect(labels).toContain('Enregistrer le brouillon')
    expect(labels).toContain('Aperçu PDF')
    expect(labels).toContain('Signer')
    expect(labels).not.toContain('Télécharger PDF')
  })

  it('offers preview, download and close but no signing for a signed document', () => {
    const wrapper = mount(AdministrativeDocumentForm, {
      props: { document: makeDoc({ status: 'signed' }), types, readonly: true },
      global: { stubs },
    })
    const labels = wrapper.findAll('button.el-button').map((b) => b.text())
    expect(labels).toContain('Aperçu PDF')
    expect(labels).toContain('Télécharger PDF')
    expect(labels).toContain('Fermer')
    expect(labels).not.toContain('Signer')
    expect(labels).not.toContain('Enregistrer le brouillon')
  })
})
