import { describe, it, expect } from 'vitest'
import {
  resolveClinicalFormSchema,
  clinicalSchemaToFields,
  generateCustomFieldsSectionHtml,
  generateCrhDiabeteHtml,
} from '../../export-templates'
import {
  CLINICAL_DOCUMENT_TYPE_VARIANTS,
  buildVariantSchema,
} from '../../migrations/lib/clinical-form-schemas'

describe('Résolution de schéma pour les exports', () => {
  it('résout un schéma v2 autonome', () => {
    const resolved = resolveClinicalFormSchema({
      version: 2,
      tabs: [{ key: 't1', title: 'T1', sections: [{ key: 's1', fields: [{ key: 'f1', type: 'text' }] }] }],
      customFields: [{ key: 'c1', label: 'Custom', type: 'text' }],
    })
    expect(resolved).not.toBeNull()
    expect(resolved!.tabs).toHaveLength(1)
    expect(resolved!.customFields).toHaveLength(1)
    expect(clinicalSchemaToFields(resolved!).map(f => f.key)).toEqual(['f1', 'c1'])
  })

  it('résout les variantes par héritage avec hiddenTabs', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRH_CARDIO')!
    const schema = buildVariantSchema(variant)
    expect(schema.extends).toBe('CRH_DIABETE')
    expect(schema.hiddenTabs).toContain('ficheDiabete')

    const resolved = resolveClinicalFormSchema(schema)!
    expect(resolved.hiddenTabs).toContain('ficheDiabete')
    const keys = resolved.tabs!.map(t => t.key)
    expect(keys).toContain('admission')
    expect(keys).not.toContain('ficheDiabete')
    // Un schéma sans onglets ni héritage reste valide et vide
    const empty = resolveClinicalFormSchema({ version: 2 })!
    expect(empty.tabs).toEqual([])
    expect(resolveClinicalFormSchema([])).toBeNull()
  })

  it('rend les champs personnalisés en HTML générique', () => {
    const html = generateCustomFieldsSectionHtml(
      [
        { key: 'note', label: 'Note <b>', type: 'text' },
        { key: 'suivi', label: 'Suivi', type: 'checkbox' },
        { key: 'liste', label: 'Liste', type: 'repeatable' },
        { key: 'absent', label: 'Absent', type: 'text' },
      ],
      { note: 'Valeur & test', suivi: true, liste: ['a', 'b'] },
    )
    expect(html).toContain('CHAMPS PERSONNALISÉS')
    expect(html).toContain('Note &lt;b&gt;')
    expect(html).toContain('Valeur &amp; test')
    expect(html).toContain('Oui')
    expect(html).toContain('a<br>b')
    expect(html).toContain('Absent')
    expect(generateCustomFieldsSectionHtml([], {})).toBe('')
    expect(generateCustomFieldsSectionHtml(undefined, {})).toBe('')
  })

  it('masque la section 7. DIABÈTE à l’export si showFicheDiabete=false', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRH_CARDIO')!
    const schema = buildVariantSchema(variant)
    const resolved = resolveClinicalFormSchema(schema)!
    const args: any[] = [
      {},
      { nom: 'Doe', prenom: 'Jane' },
      {},
      { name: 'Clinique' },
      null,
    ]
    const withDiabete = generateCrhDiabeteHtml(...args)
    const withoutDiabete = generateCrhDiabeteHtml(
      ...args,
      undefined,
      undefined,
      { showFicheDiabete: resolved!.hiddenTabs!.includes('ficheDiabete') ? false : true },
    )
    expect(withDiabete).toContain('7. DIABÈTE')
    expect(withoutDiabete).not.toContain('7. DIABÈTE')
    expect(withoutDiabete).toContain('11. ÉVOLUTION ET AVIS')
  })

  it('masque la section 11. ÉVOLUTION à l’export si showEvolution=false', () => {
    const variant = CLINICAL_DOCUMENT_TYPE_VARIANTS.find(v => v.code === 'CRC_CARDIO')!
    const schema = buildVariantSchema(variant)
    const resolved = resolveClinicalFormSchema(schema)!
    const args: any[] = [
      {},
      { nom: 'Doe', prenom: 'Jane' },
      {},
      { name: 'Clinique' },
      null,
    ]
    const html = generateCrhDiabeteHtml(
      ...args,
      undefined,
      undefined,
      { showFicheDiabete: !resolved!.hiddenTabs!.includes('ficheDiabete'), showEvolution: !resolved!.hiddenTabs!.includes('evolution') },
    )
    expect(html).toContain('7. DIABÈTE')
    expect(html).not.toContain('11. ÉVOLUTION ET AVIS')
  })
})
