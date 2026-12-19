// @vitest-environment jsdom

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import router, { routes } from '../index'

describe('documents vierges wiring', () => {
  it('registers the global route under /app with matching meta', () => {
    const app = routes.find((r) => r.path === '/app')!
    const route = app.children!.find((r) => r.name === 'documents-vierges')
    expect(route).toBeDefined()
    expect(route!.path).toBe('documents-vierges')
    expect(route!.meta).toEqual({
      requiresAuth: true,
      roles: ['ADMIN', 'SECRETAIRE', 'MEDECIN'],
      title: 'Documents Vierges',
    })
  })

  it('resolves /app/documents-vierges to the new route', () => {
    const resolved = router.resolve('/app/documents-vierges')
    expect(resolved.name).toBe('documents-vierges')
    expect(resolved.path).toBe('/app/documents-vierges')
  })

  it('no longer registers the patient formulaire-vierge child route', () => {
    const app = routes.find((r) => r.path === '/app')!
    const patients = app.children!.find((r) => r.path === 'patients/:id')!
    expect(patients.children!.some((r) => r.name === 'patient-formulaire-vierge')).toBe(false)
  })

  it('wires the global sidebar entry and removes the legacy patient wiring', () => {
    const root = process.cwd()
    const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/SideBar.vue'), 'utf8')
    const topbar = fs.readFileSync(path.join(root, 'src/components/layout/TopBar.vue'), 'utf8')
    const layout = fs.readFileSync(path.join(root, 'src/views/patients/PatientLayout.vue'), 'utf8')

    expect(sidebar).toContain("router.push('/app/documents-vierges')")
    expect(sidebar).toContain('Documents Vierges')
    expect(sidebar).not.toContain("index: 'patient-formulaire-vierge'")
    expect(sidebar).not.toContain("'patient-formulaire-vierge',")
    expect(topbar).not.toContain("'patient-formulaire-vierge',")
    expect(layout).not.toContain("'patient-formulaire-vierge':")
  })
})
