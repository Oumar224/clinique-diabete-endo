// @vitest-environment jsdom

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { routes } from '../index'

function patientChildren() {
  const app = routes.find((r) => r.path === '/app')!
  const patients = app.children!.find((r) => r.path === 'patients/:id')!
  return patients.children!
}

describe('formulaire vierge wiring', () => {
  it('registers the route under /app/patients/:id with matching meta', () => {
    const route = patientChildren().find((r) => r.name === 'patient-formulaire-vierge')
    expect(route).toBeDefined()
    expect(route!.path).toBe('formulaire-vierge')
    expect(route!.meta).toEqual({
      label: 'Formulaire Vierge', icon: 'Document', title: 'Formulaires Vierges',
      roles: ['MEDECIN', 'SECRETAIRE', 'ADMIN'],
    })
  })

  it('wires the section band, sidebar and topbar', () => {
    const root = process.cwd()
    const layout = fs.readFileSync(path.join(root, 'src/views/patients/PatientLayout.vue'), 'utf8')
    const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/SideBar.vue'), 'utf8')
    const topbar = fs.readFileSync(path.join(root, 'src/components/layout/TopBar.vue'), 'utf8')
    expect(layout).toContain("'patient-formulaire-vierge': { label: 'Formulaire Vierge', icon: Document }")
    expect(sidebar).toContain("index: 'patient-formulaire-vierge', label: 'Formulaire Vierge'")
    expect(sidebar).toContain("'patient-formulaire-vierge',")
    expect(topbar).toContain("'patient-formulaire-vierge',")
  })
})
