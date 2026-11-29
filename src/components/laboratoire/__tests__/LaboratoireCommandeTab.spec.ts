// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(
  resolve(process.cwd(), 'src/components/laboratoire/LaboratoireCommandeTab.vue'),
  'utf8',
)

describe('LaboratoireCommandeTab — bon de commande imprimable', () => {
  it('propose un bouton Aperçu / PDF dans le détail de la commande', () => {
    expect(source).toContain('Aperçu / PDF')
    expect(source).toContain('@click="openLaboPreview"')
    expect(source).toContain(':disabled="detail?.id == null"')
  })

  it('branche l’aperçu et le téléchargement sur les canaux laboratoire', () => {
    expect(source).toContain('channel="export:labo-commande-preview"')
    expect(source).toContain('download-channel="export:labo-commande-pdf"')
    expect(source).toContain('orientation="landscape"')
    expect(source).toContain(':params="laboPreviewParams"')
  })

  it('transmet l’identifiant de la commande affichée', () => {
    expect(source).toMatch(/const laboPreviewParams = computed\(\(\) => \(\{ id: detail\.value\?\.id \?\? 0 \}\)\)/)
    expect(source).toContain('laboPreviewRef.value?.open()')
  })

  it('importe le composant d’aperçu partagé et l’icône Document', () => {
    expect(source).toContain("import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'")
    expect(source).toMatch(/import \{ Document, Plus, Refresh, Search \} from '@element-plus\/icons-vue'/)
  })
})
