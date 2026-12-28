// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, nextTick, ref } from 'vue'
import type { ClinicalDocumentDTO, ClinicalDocumentTypeDTO } from '@/composables/useClinicalDocuments'

// ─── Mock Element Plus ─────────────────────────────────────────────

const { mockConfirm, mockPreviewOpen, mockIpcInvoke } = vi.hoisted(() => ({
  mockConfirm: vi.fn(),
  mockPreviewOpen: vi.fn(),
  mockIpcInvoke: vi.fn(),
}))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  ElMessageBox: { confirm: mockConfirm },
}))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: ref({
      id: 42,
      nom: 'Doe',
      prenom: 'John',
      civilite: 'M',
      telephone: '620-000-000',
      adresse: 'Conakry',
      profession: 'Enseignant',
      medecin_traitant: 'Dr. Camara',
    }),
    age: ref(45),
  }),
}))

vi.mock('@/utils/ipc', () => ({
  ipcInvoke: mockIpcInvoke,
}))

// ─── Stubs ─────────────────────────────────────────────────────────

const DynamicFormRendererStub = {
  name: 'DynamicFormRenderer',
  template: '<div class="dynamic-form-renderer-stub"><slot /></div>',
  props: ['schema', 'modelValue', 'disabled'],
  emits: ['update:modelValue'],
  methods: {
    validate: vi.fn().mockResolvedValue(true),
    resetValidation: vi.fn(),
  },
}

const ClinicalDocSectionStub = {
  name: 'ClinicalDocSection',
  template: '<div class="clinical-doc-section-stub" />',
  props: ['label', 'keys', 'fields', 'modelValue', 'readonly', 'defaultOpen'],
  methods: {
    validate: vi.fn().mockResolvedValue(true),
    resetValidation: vi.fn(),
    open: vi.fn(),
  },
}

const FormPreviewStub = {
  name: 'FormPreview',
  template: '<div class="form-preview-stub" />',
  props: ['title', 'fields', 'variant', 'emptyText', 'hideHeader', 'deletable'],
  emits: ['edit', 'delete'],
}

const EL_STUBS: Record<string, any> = {
  'el-empty': {
    template: '<div class="el-empty" :description="description"><slot /></div>',
    props: ['description', 'imageSize'],
  },
  'el-alert': {
    template: '<div class="el-alert" :title="title" :type="type"><slot /></div>',
    props: ['title', 'type', 'showIcon', 'closable'],
  },
  'el-tag': {
    template: '<span class="el-tag" :type="type"><slot /></span>',
    props: ['type', 'size', 'effect'],
  },
  'el-button': {
    template: '<button class="el-button" :disabled="disabled" :type="type" :loading="loading" @click="$emit(\'click\', $event)"><slot /></button>',
    props: ['disabled', 'type', 'size', 'text', 'loading'],
    emits: ['click'],
  },
  'el-tabs': {
    name: 'ElTabsStub',
    template: '<div class="el-tabs"><slot /></div>',
    props: ['modelValue', 'type'],
    provide() { return { activeSectionTab: computed(() => this.modelValue) } },
  },
  'el-tab-pane': {
    name: 'ElTabPaneStub',
    template: '<div class="el-tab-pane" :data-active="name === activeSectionTab"><slot /></div>',
    props: ['label', 'name'],
    inject: { activeSectionTab: { default: () => ref('') } },
  },
  HtmlPreviewDialog: {
    name: 'HtmlPreviewDialog',
    template: '<div class="html-preview-dialog-stub" />',
    props: ['title', 'channel', 'downloadChannel', 'docDownloadChannel', 'params'],
    methods: { open: mockPreviewOpen },
  },
}

import ClinicalDocForm from '../ClinicalDocForm.vue'

// ─── Test fixtures ─────────────────────────────────────────────────

const CONSULT_TYPE_ID = '11111111-1111-4111-1111-111111111111'

const documentType: ClinicalDocumentTypeDTO = {
  id: CONSULT_TYPE_ID,
  code: 'CONSULTATION_NOTE',
  label: 'Compte rendu de consultation',
  description: 'Compte rendu détaillé d\'une consultation médicale',
  formSchema: [
    { key: 'reason', type: 'textarea', label: 'Motif', required: true },
    { key: 'diagnosis', type: 'textarea', label: 'Diagnostic', required: true },
  ],
  category: 'consultation',
}

const draftDocument: ClinicalDocumentDTO = {
  id: 'doc-001',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: CONSULT_TYPE_ID,
  title: 'Compte rendu de consultation',
  status: 'draft',
  formData: { reason: 'Douleur thoracique', diagnosis: '' },
  createdBy: 'Dr. Diallo',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T10:00:00.000Z',
}

const signedDocument: ClinicalDocumentDTO = {
  ...draftDocument,
  id: 'doc-002',
  status: 'signed',
  formData: { reason: 'Douleur thoracique', diagnosis: 'Angine de poitrine' },
  signedAt: '2024-06-15T11:00:00.000Z',
  signedBy: 'Dr. Diallo',
}

const importedDocument: ClinicalDocumentDTO = {
  id: 'doc-003',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: CONSULT_TYPE_ID,
  title: 'Compte rendu importé',
  status: 'draft',
  formData: {},
  source: 'imported',
  pdfPath: '/path/to/imported-doc.pdf',
  createdBy: 'Dr. Diallo',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T12:00:00.000Z',
}

const importedDocumentNoPdf: ClinicalDocumentDTO = {
  id: 'doc-004',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: CONSULT_TYPE_ID,
  title: 'Image importée',
  status: 'draft',
  formData: {},
  source: 'imported',
  createdBy: 'Dr. Diallo',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T12:00:00.000Z',
}

const importedPdfDoc: ClinicalDocumentDTO = {
  id: 'doc-imported-pdf',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: '',
  title: 'rapport.pdf',
  status: 'draft',
  formData: {},
  source: 'imported',
  pdfPath: '/path/to/rapport.pdf',
  createdBy: 'Dr. Test',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T10:00:00.000Z',
}

const importedImageDoc: ClinicalDocumentDTO = {
  id: 'doc-imported-img',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: '',
  title: 'radio.jpg',
  status: 'draft',
  formData: {},
  source: 'imported',
  pdfPath: '/path/to/radio.jpg',
  createdBy: 'Dr. Test',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T10:00:00.000Z',
}

const importedDocDoc: ClinicalDocumentDTO = {
  id: 'doc-imported-doc',
  contactId: '1',
  patientId: '42',
  serviceId: '5',
  documentTypeId: '',
  title: 'compte-rendu.docx',
  status: 'draft',
  formData: {},
  source: 'imported',
  pdfPath: '/path/to/compte-rendu.docx',
  createdBy: 'Dr. Test',
  createdAt: '2024-06-15T10:00:00.000Z',
  updatedAt: '2024-06-15T10:00:00.000Z',
}

describe('ClinicalDocForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConfirm.mockResolvedValue(true)
    DynamicFormRendererStub.methods.validate.mockResolvedValue(true)
    DynamicFormRendererStub.methods.resetValidation.mockReset()
    ClinicalDocSectionStub.methods.validate.mockResolvedValue(true)
    ClinicalDocSectionStub.methods.resetValidation.mockReset()
  })

  function createWrapper({
    document: doc = null,
    docType = null,
    readonly = false,
  }: {
    document?: ClinicalDocumentDTO | null
    docType?: ClinicalDocumentTypeDTO | null
    readonly?: boolean
  } = {}) {
    return mount(ClinicalDocForm, {
      props: {
        document: doc,
        documentType: docType,
        readonly,
      },
      global: {
        stubs: {
          ...EL_STUBS,
          DynamicFormRenderer: DynamicFormRendererStub,
          HtmlPreviewDialog: EL_STUBS.HtmlPreviewDialog,
          ClinicalDocSection: ClinicalDocSectionStub,
        },
      },
      attachTo: document.body,
    })
  }

  // ─── Empty state ─────────────────────────────────────────────────

  describe('empty state', () => {
    it('shows empty state when no document is selected', () => {
      const wrapper = createWrapper()
      const empty = wrapper.find('.el-empty')
      expect(empty.exists()).toBe(true)
      expect(empty.attributes('description')).toBe('Sélectionnez un document')
    })

    it('does not show document type not found when no document is selected', () => {
      const wrapper = createWrapper()
      // Should show the first empty, not the second
      const empties = wrapper.findAll('.el-empty')
      expect(empties).toHaveLength(1)
    })
  })

  // ─── Document type not found ─────────────────────────────────────

  describe('document type not found', () => {
    it('shows empty state when document is provided but documentType is null', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: null })
      const empty = wrapper.find('.el-empty')
      expect(empty.exists()).toBe(true)
      expect(empty.attributes('description')).toBe('Type de document introuvable')
    })
  })

  // ─── Document selected (normal view) ─────────────────────────────

  describe('document selected', () => {
    it('renders the document title from documentType', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      expect(wrapper.text()).toContain('Compte rendu de consultation')
    })

    it('renders the status tag', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const tag = wrapper.find('.el-tag')
      expect(tag.exists()).toBe(true)
      expect(tag.text()).toContain('Brouillon')
    })

    it('renders meta information (created by, created date)', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      expect(wrapper.text()).toContain('Dr. Diallo')
    })

    it('renders the section with the correct schema', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const section = wrapper.findComponent(ClinicalDocSectionStub)
      expect(section.exists()).toBe(true)
      expect(section.props('fields')).toEqual(documentType.formSchema)
      expect(section.props('readonly')).toBe(false)
    })

    it('shows save button for draft documents', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const saveBtn = buttons.find(b => b.text().includes('Enregistrer'))
      expect(saveBtn).toBeDefined()
    })

    it('shows sign button for draft documents', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const signBtn = buttons.find(b => b.text().includes('Signer'))
      expect(signBtn).toBeDefined()
    })
  })

  // ─── Read-only / lock alert ──────────────────────────────────────

  describe('readonly state', () => {
    it('forwards readonly as disabled to the section', () => {
      const wrapper = createWrapper({ document: signedDocument, docType: documentType, readonly: true })
      const section = wrapper.findComponent(ClinicalDocSectionStub)
      expect(section.exists()).toBe(true)
      expect(section.props('readonly')).toBe(true)
    })

    it('does not disable the section when not readonly', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType, readonly: false })
      const section = wrapper.findComponent(ClinicalDocSectionStub)
      expect(section.exists()).toBe(true)
      expect(section.props('readonly')).toBe(false)
    })

    it('disables editing controls when readonly', () => {
      const wrapper = createWrapper({ document: signedDocument, docType: documentType, readonly: true })
      // Plus de bouton Signer au niveau document
      expect(wrapper.text()).not.toContain('Signer')
      // Le bouton document "Enregistrer Brouillon" est désactivé
      const draftBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Enregistrer Brouillon'))
      expect(draftBtn).toBeDefined()
      expect(draftBtn!.attributes('disabled')).toBeDefined()
      // La section est en lecture seule
      const section = wrapper.findComponent(ClinicalDocSectionStub)
      expect(section.props('readonly')).toBe(true)
    })
  })

  // ─── Save button ─────────────────────────────────────────────────

  describe('save', () => {
    it('emits save event with form data when save button is clicked', async () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const saveBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Enregistrer'))
      expect(saveBtn).toBeDefined()
      await saveBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(wrapper.emitted('save')).toBeDefined()
      const emittedData = wrapper.emitted('save')![0][0] as Record<string, any>
      expect(emittedData.reason).toBe('Douleur thoracique')
    })

    it('does not emit save when validation fails', async () => {
      // Make ClinicalDocSection.validate return false
      ClinicalDocSectionStub.methods.validate.mockResolvedValue(false)

      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const saveBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Enregistrer'))
      await saveBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(wrapper.emitted('save')).toBeUndefined()
    })

    it('shows warning message when validation fails', async () => {
      ClinicalDocSectionStub.methods.validate.mockResolvedValue(false)

      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const saveBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Enregistrer'))
      await saveBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      // ElMessage.warning should have been called
      const ElMessage = (await import('element-plus')).ElMessage
      expect(ElMessage.warning).toHaveBeenCalled()
    })
  })

  // ─── Sign button ─────────────────────────────────────────────────

  describe('sign', () => {
    it('shows confirm dialog then emits sign event', async () => {
      mockConfirm.mockResolvedValue(true)
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const signBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Signer'))
      expect(signBtn).toBeDefined()
      await signBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      // Confirm dialog should have been shown
      expect(mockConfirm).toHaveBeenCalled()

      // Save should have been emitted first
      expect(wrapper.emitted('save')).toBeDefined()

      // Then sign should be emitted
      expect(wrapper.emitted('sign')).toBeDefined()
    })

    it('does not emit sign when confirm is cancelled', async () => {
      mockConfirm.mockRejectedValue(new Error('Cancel'))
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const signBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Signer'))
      await signBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(wrapper.emitted('sign')).toBeUndefined()
    })

    it('does not emit sign when validation fails', async () => {
      ClinicalDocSectionStub.methods.validate.mockResolvedValue(false)
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })

      const signBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Signer'))
      await signBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(mockConfirm).not.toHaveBeenCalled()
      expect(wrapper.emitted('sign')).toBeUndefined()
    })

    it('shows "Resigner" on the sign button for a signed document', () => {
      const wrapper = createWrapper({ document: signedDocument, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const signBtn = buttons.find(b => b.text().includes('Resigner'))
      expect(signBtn).toBeDefined()
    })

    it('asks for confirmation and re-signs a signed document, warning the old signature will be overwritten', async () => {
      const wrapper = createWrapper({ document: signedDocument, docType: documentType })

      const signBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Resigner'))
      expect(signBtn).toBeDefined()
      await signBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(mockConfirm).toHaveBeenCalledWith(
        'Resigner ce document ? L\'ancienne signature sera écrasée.',
        'Re-signature',
        expect.objectContaining({ confirmButtonText: 'Resigner', type: 'warning' }),
      )
      expect(wrapper.emitted('save')).toBeDefined()
      expect(wrapper.emitted('sign')).toBeDefined()
    })

    it('does not emit sign when re-sign confirmation is cancelled', async () => {
      mockConfirm.mockRejectedValue(new Error('Cancel'))
      const wrapper = createWrapper({ document: signedDocument, docType: documentType })

      const signBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Resigner'))
      await signBtn!.trigger('click')

      await new Promise(r => setTimeout(r, 0))

      expect(wrapper.emitted('sign')).toBeUndefined()
    })

    it('delegates signing of ORDONNANCE_LIBRE to the dedicated form without a local confirmation', async () => {
      const ordonnanceDocType: ClinicalDocumentTypeDTO = {
        ...documentType,
        id: 'ordinance-type-id',
        code: 'ORDONNANCE_LIBRE',
        label: 'Ordonnance libre',
      }
      const wrapper = mount(ClinicalDocForm, {
        props: {
          document: draftDocument,
          documentType: ordonnanceDocType,
          readonly: false,
        },
        global: {
          stubs: {
            ...EL_STUBS,
            DynamicFormRenderer: DynamicFormRendererStub,
            OrdonnanceLibreForm: {
              template: '<div class="ord-libre-stub" />',
              emits: ['save', 'sign', 'close'],
            },
          },
        },
        attachTo: document.body,
      })

      await wrapper.vm.handleSign()

      await new Promise(r => setTimeout(r, 0))

      expect(mockConfirm).not.toHaveBeenCalled()
      expect(wrapper.emitted('sign')).toBeDefined()
    })
  })

  // ─── Close behavior ──────────────────────────────────────────────

  describe('close', () => {
    it('does not render a close button in non-CRH form (parent handles navigation)', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const closeBtn = buttons.find(b => b.text().includes('Fermer'))
      expect(closeBtn).toBeUndefined()
    })
  })

  // ─── Signed document meta ────────────────────────────────────────

  describe('signed document meta', () => {
    it('displays signed date and signed by for signed documents', () => {
      const wrapper = createWrapper({ document: signedDocument, docType: documentType, readonly: true })
      expect(wrapper.text()).toContain('Signé le')
      expect(wrapper.text()).toContain('Dr. Diallo')
    })

    it('does not display signed info for draft documents', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      expect(wrapper.text()).not.toContain('Signé le')
    })
  })

  // ─── Imported document viewer ─────────────────────────────────────

  describe('imported document viewer', () => {
    it('shows "Importé" tag when document.source is "imported"', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      const tags = wrapper.findAll('.el-tag')
      const importedTag = tags.find(t => t.text().includes('Importé'))
      expect(importedTag).toBeDefined()
    })

    it('shows document title for imported documents', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      expect(wrapper.text()).toContain('Compte rendu importé')
    })

    it('shows "Ouvrir dans le visionneuse système" button when pdfPath exists', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const openBtn = buttons.find(b => b.text().includes('Ouvrir dans le visionneuse système'))
      expect(openBtn).toBeDefined()
    })

    it('does not show "Ouvrir dans le visionneuse système" button when pdfPath is absent', () => {
      const wrapper = createWrapper({ document: importedDocumentNoPdf, docType: documentType })
      const buttons = wrapper.findAll('.el-button')
      const openBtn = buttons.find(b => b.text().includes('Ouvrir dans le visionneuse système'))
      expect(openBtn).toBeUndefined()
    })

    it('shows metadata (created by, created date) for imported documents', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      expect(wrapper.text()).toContain('Créé par')
      expect(wrapper.text()).toContain('Dr. Diallo')
      expect(wrapper.text()).toContain('Créé le')
      expect(wrapper.text()).toContain('Importé le')
    })

    it('does NOT show the DynamicFormRenderer for imported documents', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      const renderer = wrapper.findComponent({ name: 'DynamicFormRenderer' })
      expect(renderer.exists()).toBe(false)
    })

    it('does NOT show the "Type de document introuvable" empty state for imported documents', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: null })
      // The imported document viewer block renders its own content (title, tag, etc.)
      // and should NOT fall through to the "Type de document introuvable" v-else block
      expect(wrapper.text()).not.toContain('Type de document introuvable')
      expect(wrapper.text()).toContain('Importé')
    })

    it('does NOT show save or sign buttons for imported documents', () => {
      const wrapper = createWrapper({ document: importedDocument, docType: documentType })
      expect(wrapper.text()).not.toContain('Enregistrer')
      expect(wrapper.text()).not.toContain('Signer')
    })

    it('uses "Document importé" as fallback title when document.title is empty', () => {
      const docNoTitle: ClinicalDocumentDTO = {
        ...importedDocument,
        title: undefined,
      }
      const wrapper = createWrapper({ document: docNoTitle, docType: documentType })
      expect(wrapper.text()).toContain('Document importé')
    })

    it('renders an iframe for PDF imported documents', () => {
      const wrapper = createWrapper({ document: importedPdfDoc, docType: null })
      const iframe = wrapper.find('iframe.doc-form__pdf-viewer')
      expect(iframe.exists()).toBe(true)
    })

    it('renders an img for image imported documents', () => {
      const wrapper = createWrapper({ document: importedImageDoc, docType: null })
      const img = wrapper.find('img.doc-form__image-viewer')
      expect(img.exists()).toBe(true)
    })

    it('shows fallback for doc imported documents', () => {
      const wrapper = createWrapper({ document: importedDocDoc, docType: null })
      const empty = wrapper.find('.el-empty')
      expect(empty.exists()).toBe(true)
      expect(empty.attributes('description')).toBe('Document importé')
    })

    it('sets iframe src to file:// protocol path for PDFs', () => {
      const wrapper = createWrapper({ document: importedPdfDoc, docType: null })
      const iframe = wrapper.find('iframe.doc-form__pdf-viewer')
      expect(iframe.attributes('src')).toBe('file:///path/to/rapport.pdf')
    })

    it('sets img src to file:// protocol path for images', () => {
      const wrapper = createWrapper({ document: importedImageDoc, docType: null })
      const img = wrapper.find('img.doc-form__image-viewer')
      expect(img.attributes('src')).toBe('file:///path/to/radio.jpg')
    })
  })

  // ─── Onglets de navigation + sous-sections (modèles fusionnés) ────────────

  describe('sectioned documents', () => {
    const sectionedDocType: ClinicalDocumentTypeDTO = {
      id: 'dt-proto',
      code: 'protocole-insuline-lente',
      label: 'Protocole insulinothérapie LENTE',
      description: '',
      formSchema: [
        { key: 'section_identite', label: 'Informations générales', type: 'static', text: 'Informations générales' },
        { key: 'typeInsuline', label: "Type d'insuline", type: 'select', options: [{ label: 'LENTE', value: 'LENTE' }, { label: 'SEMI-LENTE', value: 'SEMI-LENTE' }] },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'nomPrenoms', label: 'Nom et Prénoms', type: 'text', required: true },
        { key: 'consignes', label: 'Consignes', type: 'static', text: 'Respecter les horaires de repas.' },
        { key: 'section_grille', label: "Grille d'ajustement", type: 'static', text: "Grille d'ajustement" },
        { key: 'grilleEntete', label: 'Grille', type: 'static', text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner' },
        { key: 'dose_0_0', label: '<0,80 — Petit-déjeuner', type: 'number' },
      ],
      category: 'other',
    }

    const protoDocument: ClinicalDocumentDTO = {
      ...draftDocument,
      id: 'doc-proto',
      documentTypeId: 'dt-proto',
      formData: { typeInsuline: 'LENTE', dose_0_0: 4 },
    }

    const hdjDocType: ClinicalDocumentTypeDTO = {
      ...sectionedDocType,
      id: 'dt-hdj',
      code: 'fiche-pratique-hdj',
      label: 'Hôpital Du Jour',
      formSchema: [
        { key: 'section_identite', label: 'Informations générales', type: 'static', text: 'Informations générales' },
        { key: 'motif', label: 'Motif', type: 'select' },
        { key: 'section_holterGlycemique', label: 'Section A — Holter glycémique', type: 'static', text: 'Section A — Holter glycémique' },
        { key: 'holterGlycemiqueResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_holterTensionnel', label: 'Section B — Holter tensionnel', type: 'static', text: 'Section B — Holter tensionnel' },
        { key: 'holterTensionnelResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_ips', label: 'Section C — IPS', type: 'static', text: 'Section C — IPS' },
        { key: 'ipsResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_ecg', label: 'Section D — ECG', type: 'static', text: 'Section D — ECG' },
        { key: 'ecgResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_hypotensionOrthostatique', label: "Section E — Test d'hypotension orthostatique", type: 'static', text: "Section E — Test d'hypotension orthostatique" },
        { key: 'hypotensionResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_bilanBiologique', label: 'Section F — Bilan sanguin / urinaire', type: 'static', text: 'Section F — Bilan sanguin / urinaire' },
        { key: 'bilanResultats', label: 'Résultats', type: 'textarea' },
        { key: 'section_commentaires', label: 'Commentaires', type: 'static', text: 'Commentaires' },
        { key: 'commentaire', label: 'Commentaire', type: 'textarea' },
        { key: 'section_prochainsRdv', label: 'Prochains RDV', type: 'static', text: 'Prochains RDV' },
        { key: 'prochainRdv', label: 'Prochain RDV', type: 'date' },
      ],
    }

    const sectionLabels = (wrapper: any) =>
      wrapper.findAllComponents(ClinicalDocSectionStub).map((s: any) => s.props('label'))

    it('creates one navigation tab per existing section', () => {
      const wrapper = createWrapper({ document: protoDocument, docType: sectionedDocType })
      const tabs = wrapper.findAll('.el-tab-pane')
      expect(tabs).toHaveLength(2)
      expect(wrapper.vm.activeTab).toBe('section_identite')
      expect(sectionLabels(wrapper)).toEqual(['Informations générales', "Grille d'ajustement"])
    })

    it('splits each existing HDJ section into its own tab', () => {
      const wrapper = createWrapper({
        document: { ...protoDocument, documentTypeId: 'dt-hdj' },
        docType: hdjDocType,
      })
      const vm = wrapper.vm as any
      expect(vm.formTabs.map((t: any) => t.label)).toEqual([
        'Informations générales',
        'Section A — Holter glycémique',
        'Section B — Holter tensionnel',
        'Section C — IPS',
        'Section D — ECG',
        "Section E — Test d'hypotension orthostatique",
        'Section F — Bilan sanguin / urinaire',
        'Commentaires',
        'Prochains RDV',
      ])
      expect(vm.formTabs.every((t: any) => t.sections.length === 1)).toBe(true)
    })

    it('keeps a single stack when the document type has no grouping', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      expect(wrapper.find('.el-tabs').exists()).toBe(false)
      expect(sectionLabels(wrapper)).toEqual(['Compte rendu de consultation'])
    })

    it('keeps each additional existing section in its own tab', () => {
      const wrapper = createWrapper({
        document: protoDocument,
        docType: {
          ...sectionedDocType,
          formSchema: [
            ...sectionedDocType.formSchema,
            { key: 'section_personnalise', label: 'Section personnalisée', type: 'static', text: 'Section personnalisée' },
            { key: 'champLibre', label: 'Champ libre', type: 'text' },
          ],
        },
      })
      const vm = wrapper.vm as any
      expect(vm.formTabs.map((t: any) => t.label)).toEqual([
        'Informations générales',
        "Grille d'ajustement",
        'Section personnalisée',
      ])
    })

    it('opens the first section by default', () => {
      const wrapper = createWrapper({ document: protoDocument, docType: sectionedDocType })
      const sections = wrapper.findAllComponents(ClinicalDocSectionStub)
      expect(sections[0].props('defaultOpen')).toBe(true)
      expect(sections[1].props('defaultOpen')).toBe(false)
    })

    it('hides auto-retrievable fields from the form but keeps them in the document data', () => {
      const wrapper = createWrapper({ document: protoDocument, docType: sectionedDocType })
      const sections = wrapper.findAllComponents(ClinicalDocSectionStub)
      const identitySection = sections.find((s: any) => s.props('label') === 'Informations générales')
      expect(identitySection!.props('fields').map((f: any) => f.key)).toEqual(['typeInsuline', 'consignes'])

      // Les valeurs auto-récupérables sont injectées dans les données (donc dans le PDF)
      const vm = wrapper.vm as any
      expect(vm.localFormData.date).toBe('2024-06-15')
      expect(vm.localFormData.nomPrenoms).toBe('John Doe')
    })

    it('fills auto-retrievable fields when the document type arrives after the document', async () => {
      const wrapper = createWrapper({ document: protoDocument, docType: null })
      const vm = wrapper.vm as any
      expect(vm.localFormData.date).toBeUndefined()

      await wrapper.setProps({ documentType: sectionedDocType })
      await flushPromises()
      await nextTick()
      expect(vm.localFormData.date).toBe('2024-06-15')
      expect(vm.localFormData.nomPrenoms).toBe('John Doe')
    })

    it('validates all mounted sections before saving', async () => {
      const wrapper = createWrapper({ document: protoDocument, docType: sectionedDocType })
      await nextTick()

      ClinicalDocSectionStub.methods.validate.mockClear()
      ClinicalDocSectionStub.methods.validate.mockResolvedValue(true)
      await (wrapper.vm as any).handleSaveDraft()
      expect(ClinicalDocSectionStub.methods.validate).toHaveBeenCalledTimes(2)
    })

    it('does not emit save when a section fails validation', async () => {
      const wrapper = createWrapper({ document: protoDocument, docType: sectionedDocType })
      await nextTick()

      ClinicalDocSectionStub.methods.validate.mockReset()
      ClinicalDocSectionStub.methods.validate.mockResolvedValue(false)
      await (wrapper.vm as any).handleSaveDraft()
      expect(wrapper.emitted('save')).toBeFalsy()
    })
  })

  // ─── Champs dérivés / auto-récupérables (HDJ) ─────────────────────────────

  describe('derived fields', () => {
    const hdjIdentityType: ClinicalDocumentTypeDTO = {
      id: 'dt-hdj',
      code: 'fiche-pratique-hdj',
      label: 'Hôpital Du Jour',
      description: '',
      formSchema: [
        { key: 'section_identite', label: 'Informations générales', type: 'static', text: 'Informations générales' },
        { key: 'nom', label: 'Nom', type: 'text', required: true },
        { key: 'prenom', label: 'Prénom', type: 'text', required: true },
        { key: 'age', label: 'Age', type: 'number', required: true },
        { key: 'ageSecond', label: 'Age', type: 'number' },
        { key: 'sexe', label: 'Sexe', type: 'select', options: [{ label: 'M', value: 'M' }, { label: 'F', value: 'F' }] },
        { key: 'residence', label: 'Résidence', type: 'text' },
        { key: 'tel', label: 'Tél', type: 'text' },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'motif', label: 'Motif', type: 'select', options: [{ label: 'Diabète', value: 'diabete' }] },
        { key: 'poids', label: 'Poids (kg)', type: 'number' },
        { key: 'taille', label: 'Taille (cm)', type: 'number' },
        { key: 'imc', label: 'IMC', type: 'number' },
      ],
      category: 'consultation',
    }

    const hdjDocument: ClinicalDocumentDTO = {
      ...draftDocument,
      id: 'doc-hdj',
      documentTypeId: 'dt-hdj',
      formData: { poids: 70, taille: 175 },
    }

    it('hides auto-retrievable identity fields from the form', () => {
      const wrapper = createWrapper({ document: hdjDocument, docType: hdjIdentityType })
      const section = wrapper.findComponent(ClinicalDocSectionStub)
      expect(section.props('fields').map((f: any) => f.key)).toEqual(['motif', 'poids', 'taille'])
    })

    it('injects the patient age (including the duplicate age field) into the data', () => {
      const wrapper = createWrapper({ document: hdjDocument, docType: hdjIdentityType })
      const vm = wrapper.vm as any
      expect(vm.localFormData.age).toBe(45)
      expect(vm.localFormData.ageSecond).toBe(45)
      expect(vm.localFormData.nom).toBe('Doe')
      expect(vm.localFormData.date).toBe('2024-06-15')
    })

    it('computes IMC from weight and height', () => {
      const wrapper = createWrapper({ document: hdjDocument, docType: hdjIdentityType })
      expect((wrapper.vm as any).localFormData.imc).toBe(22.9)
    })

    it('recomputes IMC when weight or height changes', async () => {
      const wrapper = createWrapper({ document: hdjDocument, docType: hdjIdentityType })
      const vm = wrapper.vm as any
      vm.localFormData.poids = 80
      await nextTick()
      expect(vm.localFormData.imc).toBe(26.1)

      vm.localFormData.taille = 180
      await nextTick()
      expect(vm.localFormData.imc).toBe(24.7)
    })

    it('does not compute IMC without weight and height', () => {
      const wrapper = createWrapper({
        document: { ...hdjDocument, formData: {} },
        docType: hdjIdentityType,
      })
      expect((wrapper.vm as any).localFormData.imc).toBeUndefined()
    })
  })

  // ─── Aperçu et export PDF (footer du formulaire, comme CRC) ───────────────

  describe('lettre bilan — dernier résultat bio', () => {
    const lettreDocType: ClinicalDocumentTypeDTO = {
      id: 'dt-lettre',
      code: 'lettre-bilan-oph-cardio',
      label: 'Lettre bilan ophtalmologique & cardiologique',
      description: '',
      formSchema: [
        { key: 'hba1c', label: 'HbA1c (%)', type: 'number' },
        { key: 'dateRealisee', label: 'Date réalisée', type: 'date' },
      ],
      category: 'other',
    }
    const lettreDoc: ClinicalDocumentDTO = {
      ...draftDocument,
      id: 'doc-lettre',
      documentTypeId: 'dt-lettre',
      title: 'Lettre bilan',
      formData: {},
    }

    it('préremplit HbA1c et date réalisée depuis le dernier résultat bio', async () => {
      mockIpcInvoke.mockResolvedValue([
        { parameterName: 'Hémoglobine glyquée (HbA1c)', value: '7.4', requestDate: '2026-12-10' },
        { parameterName: 'Glycémie', value: '1.1', requestDate: '2026-12-15' },
      ])
      const wrapper = createWrapper({ document: lettreDoc, docType: lettreDocType })
      await flushPromises()
      await nextTick()
      expect(mockIpcInvoke).toHaveBeenCalledWith('exam-results:list-by-patient', { patientId: 42 })
      const vm = wrapper.vm as any
      expect(vm.localFormData.hba1c).toBe(7.4)
      expect(vm.localFormData.dateRealisee).toBe('2026-12-10')
    })

    it('attend le préremplissage bio avant de monter les sections', async () => {
      let resolveResults: (value: any[]) => void = () => {}
      const pendingResults = new Promise<any[]>(resolve => { resolveResults = resolve })
      mockIpcInvoke.mockReturnValueOnce(pendingResults)
      const wrapper = createWrapper({ document: lettreDoc, docType: lettreDocType })
      expect(wrapper.findAllComponents(ClinicalDocSectionStub)).toHaveLength(0)

      resolveResults([
        { parameterName: 'HbA1c', value: '7.4', requestDate: '2026-12-10' },
      ])
      await flushPromises()
      await nextTick()

      const sections = wrapper.findAllComponents(ClinicalDocSectionStub)
      expect(sections.length).toBeGreaterThan(0)
      expect((sections[0].props('modelValue') as any).hba1c).toBe(7.4)
      expect((sections[0].props('modelValue') as any).dateRealisee).toBe('2026-12-10')
    })

    it('ne réécrit pas une saisie existante', async () => {
      mockIpcInvoke.mockResolvedValue([
        { parameterName: 'HbA1c', value: '8.2', requestDate: '2026-12-20' },
      ])
      const wrapper = createWrapper({
        document: { ...lettreDoc, id: 'doc-lettre-2', formData: { hba1c: 6.5, dateRealisee: '2026-11-01' } },
        docType: lettreDocType,
      })
      await flushPromises()
      await nextTick()
      const vm = wrapper.vm as any
      expect(vm.localFormData.hba1c).toBe(6.5)
      expect(vm.localFormData.dateRealisee).toBe('2026-11-01')
    })
  })

  describe('preview and pdf', () => {
    it('opens the inline preview dialog', async () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const previewBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Prévisualisation'))
      expect(previewBtn).toBeDefined()
      await previewBtn!.trigger('click')
      expect(mockPreviewOpen).toHaveBeenCalled()
    })

    it('passes the document id to the preview dialog', () => {
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const dialog = wrapper.findComponent({ name: 'HtmlPreviewDialog' })
      expect(dialog.props('channel')).toBe('clinical-documents:preview')
      expect(dialog.props('downloadChannel')).toBe('clinical-documents:export-pdf')
      expect(dialog.props('params')).toEqual({ docId: 'doc-001' })
    })

    it('exports the PDF through the clinical export channel', async () => {
      mockIpcInvoke.mockResolvedValue('/tmp/doc.pdf')
      const wrapper = createWrapper({ document: draftDocument, docType: documentType })
      const pdfBtn = wrapper.findAll('.el-button').find(b => b.text().includes('Télécharger PDF'))
      await pdfBtn!.trigger('click')
      await nextTick()

      expect(mockIpcInvoke).toHaveBeenCalledWith('clinical-documents:export-pdf', { docId: 'doc-001' })
    })
  })
})
