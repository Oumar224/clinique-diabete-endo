// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DocumentSectionNav from '../DocumentSectionNav.vue'

const TABS = [
  { key: 'parametres', label: 'Paramètres' },
  { key: 'grille', label: 'Grille d’ajustement' },
]

describe('DocumentSectionNav', () => {
  it('rend les onglets de navigation et marque l’onglet actif', () => {
    const wrapper = mount(DocumentSectionNav, {
      props: { tabs: TABS, modelValue: 'parametres' },
    })
    const buttons = wrapper.findAll('button[role="tab"]')
    expect(buttons.map((b) => b.text())).toEqual(['Paramètres', 'Grille d’ajustement'])
    expect(buttons[0].attributes('aria-selected')).toBe('true')
    expect(buttons[1].attributes('aria-selected')).toBe('false')
    expect(buttons[0].classes()).toContain('document-section-nav__tab--active')
  })

  it('émet update:modelValue au clic sur un onglet', async () => {
    const wrapper = mount(DocumentSectionNav, {
      props: { tabs: TABS, modelValue: 'parametres' },
    })
    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['grille'])
  })
})
