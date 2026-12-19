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

describe('documents vierges navigation wiring', () => {
  it('registers the global documents-vierges route at /app with matching meta', () => {
    const app = routes.find((r) => r.path === '/app')!
    const route = app.children!.find((r) => r.name === 'documents-vierges')
    expect(route).toBeDefined()
    expect(route!.path).toBe('documents-vierges')
    expect(route!.meta!.roles).toEqual(['ADMIN', 'SECRETAIRE', 'MEDECIN'])
  })

  it('points the documents-vierges route at DocumentsViergesView', () => {
    const root = process.cwd()
    const router = fs.readFileSync(path.join(root, 'src/router/index.ts'), 'utf8')
    expect(router).toMatch(
      /name: 'documents-vierges',[\s\S]*?component: \(\) => import\('@\/views\/DocumentsViergesView\.vue'\)/,
    )
  })

  it('no longer exposes the legacy patient formulaire-vierge child route', () => {
    expect(patientChildren().some((r) => r.name === 'patient-formulaire-vierge')).toBe(false)
  })

  it('drops the patient submenu entry and PATIENT_ROUTES membership from the sidebar', () => {
    const root = process.cwd()
    const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/SideBar.vue'), 'utf8')
    const submenu = sidebar.slice(sidebar.indexOf('const patientSubmenuItems'), sidebar.indexOf('function matchesSearch'))
    const patientRoutes = sidebar.slice(sidebar.indexOf('const PATIENT_ROUTES'), sidebar.indexOf('const isPatientRoute'))

    expect(submenu).not.toContain("'patient-formulaire-vierge'")
    expect(patientRoutes).not.toContain("'patient-formulaire-vierge'")
  })

  it('lists Documents Vierges as a global sidebar entry', () => {
    const root = process.cwd()
    const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/SideBar.vue'), 'utf8')

    expect(sidebar).toContain("router.push('/app/documents-vierges')")
    expect(sidebar).toContain('Documents Vierges')
  })

  it('drops patient-formulaire-vierge from PATIENT_ROUTE_NAMES in the topbar', () => {
    const root = process.cwd()
    const topbar = fs.readFileSync(path.join(root, 'src/components/layout/TopBar.vue'), 'utf8')
    const names = topbar.slice(topbar.indexOf('const PATIENT_ROUTE_NAMES'), topbar.indexOf('const isPatientRoute'))

    expect(names).not.toContain("'patient-formulaire-vierge'")
  })

  it('drops patient-formulaire-vierge from SECTION_INFO in the patient layout', () => {
    const root = process.cwd()
    const layout = fs.readFileSync(path.join(root, 'src/views/patients/PatientLayout.vue'), 'utf8')
    const sectionInfo = layout.slice(layout.indexOf('const SECTION_INFO'), layout.indexOf('const route = useRoute'))

    expect(sectionInfo).not.toContain("'patient-formulaire-vierge'")
  })
})
