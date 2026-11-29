import { describe, expect, it } from 'vitest'
import { generateBonCommandeHtml, generateBonCommandeLaboHtml } from '../../export-templates'

const hospital = { name: 'Clinique CDE', address: 'Ratoma', city: 'Conakry', phone: '620000000' }

const laboHtml = generateBonCommandeLaboHtml({
  commande: {
    numero: 'BCL-20261022-0007',
    dateCommande: '2026-10-22',
    datePrevue: '2026-11-03',
    statut: 'envoyee',
    fournisseurNom: 'Laboratoire Sainte-Marie SARL',
    notes: 'Livraison au magasin central',
    lignes: [
      {
        code: 'REA-012',
        article: 'Réactif Glucose oxydase',
        categorie: 'reactif',
        unite: 'flacon',
        quantiteCommandee: 25,
      },
      {
        code: 'CON-004',
        article: 'Pointes de pipette 200 µL',
        categorie: 'consommable',
        unite: 'boîte',
        quantiteCommandee: 10,
      },
    ],
  },
  hospital,
  logoBase64: null,
  generatedAt: '22/10/2026 09:15',
})

describe('generateBonCommandeLaboHtml', () => {
  it('affiche les six colonnes labo et aucune colonne pharmacie', () => {
    expect(laboHtml).toMatch(/<th[^>]*>\s*N°\s*<\/th>/)
    expect(laboHtml).toMatch(/<th[^>]*>\s*Code\s*<\/th>/)
    expect(laboHtml).toMatch(/<th[^>]*>\s*Article\s*<\/th>/)
    expect(laboHtml).toMatch(/<th[^>]*>\s*Catégorie\s*<\/th>/)
    expect(laboHtml).toMatch(/<th[^>]*>\s*Unité\s*<\/th>/)
    expect(laboHtml).toMatch(/<th[^>]*>\s*Quantité\s*<\/th>/)
    expect((laboHtml.match(/<th[ >]/g) ?? []).length).toBe(6)

    expect(laboHtml).not.toMatch(/<th[^>]*>\s*DCI\s*<\/th>/)
    expect(laboHtml).not.toMatch(/<th[^>]*>\s*Forme\s*<\/th>/)
    expect(laboHtml).not.toMatch(/<th[^>]*>\s*Dosage\s*<\/th>/)
    expect(laboHtml).not.toMatch(/<th[^>]*>\s*Conditionnement\s*<\/th>/)
    expect(laboHtml).not.toMatch(/<th[^>]*>\s*Quantité commandée\s*<\/th>/)

    expect(laboHtml).toContain('REA-012')
    expect(laboHtml).toContain('Réactif Glucose oxydase')
    expect(laboHtml).toContain('<td>Réactif</td>')
    expect(laboHtml).toContain('flacon')
    expect(laboHtml).toContain('CON-004')
    expect(laboHtml).toContain('Pointes de pipette 200 µL')
    expect(laboHtml).toContain('Consommable')
    expect(laboHtml).toContain('boîte')
  })

  it('ne contient aucun prix, montant ni total financier', () => {
    // Le total de quantité reste autorisé ; les totaux financiers sont interdits.
    expect(laboHtml).toContain('TOTAL QUANTITÉ')
    expect(laboHtml).toContain('<td class="center">35</td>')
    expect(laboHtml).not.toContain('TOTAUX')
    expect(laboHtml).not.toMatch(/prix|montant|GNF|P\.U\./i)
    expect(laboHtml).not.toContain('500 000')
  })

  it('partage en-tête, métadonnées, signatures, pied de page et CSS A4 paysage', () => {
    expect(laboHtml).toContain('RÉPUBLIQUE DE GUINÉE')
    expect(laboHtml).toContain('Clinique CDE')
    expect(laboHtml).toContain('BON DE COMMANDE')
    expect(laboHtml).toContain('BCL-20261022-0007')
    expect(laboHtml).toContain('Document généré par CDE')
    expect(laboHtml).toContain('size: A4 landscape')
    expect(laboHtml).toContain('@media screen')
    expect(laboHtml).toContain('table-layout: fixed')
    expect(laboHtml).toContain('22/10/2026')
    expect(laboHtml).toContain('03/11/2026')
    expect(laboHtml).toContain('Pharmacien chef')
    expect(laboHtml).toContain('Directeur de l’établissement')
    expect(laboHtml).not.toContain('Visa DPS-DCS')
    expect(laboHtml).not.toContain('Cachet et signature')
    expect((laboHtml.match(/class="signature"/g) ?? []).length).toBe(2)
    expect(laboHtml).toContain('Livraison au magasin central')
  })

  it('adresse le bon au fournisseur réel et traduit le statut', () => {
    expect(laboHtml).toContain('Laboratoire Sainte-Marie SARL')
    expect(laboHtml).not.toContain('Pharmacie Centrale de Guinée')
    expect(laboHtml).toContain('Envoyée')
    expect(laboHtml).not.toContain('>envoyee<')
  })

  it('échappe les données saisies', () => {
    const malicious = generateBonCommandeLaboHtml({
      commande: {
        numero: 'BCL-1',
        dateCommande: '2026-10-22',
        fournisseurNom: '<script>alert(1)</script>',
        lignes: [{ code: '<b>x</b>', article: '<img src=x onerror=alert(1)>', categorie: '<i>c</i>', quantiteCommandee: 1 }],
      },
      hospital: {},
      logoBase64: null,
    })
    expect(malicious).not.toContain('<script>alert(1)</script>')
    expect(malicious).not.toContain('<img src=x')
    expect(malicious).not.toContain('<b>x</b>')
    expect(malicious).not.toContain('<i>c</i>')
    expect(malicious).toContain('&lt;script&gt;')
  })

  it('affiche une ligne vide et un total à zéro sans lignes', () => {
    const empty = generateBonCommandeLaboHtml({
      commande: {
        numero: 'BCL-VIDE',
        dateCommande: '2026-10-22',
        lignes: [],
      },
      hospital,
      logoBase64: null,
    })
    expect(empty).toContain('Aucune ligne')
    expect(empty).toContain('colspan="6"')
    expect(empty).toContain('<td class="center">0</td>')
  })

  it('conserve le libellé brut pour une catégorie inconnue', () => {
    const unknown = generateBonCommandeLaboHtml({
      commande: {
        numero: 'BCL-CAT',
        dateCommande: '2026-10-22',
        lignes: [{ article: 'Produit exotique', categorie: 'exotique', quantiteCommandee: 2 }],
      },
      hospital,
      logoBase64: null,
    })
    expect(unknown).toContain('<td>exotique</td>')
  })

  it('affiche un tiret pour les champs absents et échappe la date de génération', () => {
    const malicious = generateBonCommandeLaboHtml({
      commande: {
        numero: 'BCL-NULL',
        dateCommande: '2026-10-22',
        lignes: [{ code: null, article: 'Produit sans code', unite: null, categorie: null, quantiteCommandee: 1 }],
      },
      hospital,
      logoBase64: null,
      generatedAt: '<script>alert(9)</script>',
    })
    expect(malicious.match(/<td(?: class="center")?>—<\/td>/g) ?? []).toHaveLength(3)
    expect(malicious).toContain('&lt;script&gt;')
    expect(malicious).not.toContain('<script>alert(9)')
  })
})

describe('non-régression du bon de commande pharmacie', () => {
  const pharmacieHtml = generateBonCommandeHtml({
    commande: {
      numero: 'BC-20261024-0001',
      dateCommande: '2026-10-24',
      statut: 'envoyee',
      fournisseurNom: 'Pharmacie Centrale de Guinée (PCG)',
      lignes: [{ designation: 'Metformine', forme: 'Comprimé', dosage: '500 mg', conditionnement: 'Boîte de 30', unite: 'cp', quantiteCommandee: 200 }],
    },
    hospital,
    logoBase64: null,
  })

  it('garde ses sept colonnes d’origine et son TOTAUX', () => {
    expect((pharmacieHtml.match(/<th[ >]/g) ?? []).length).toBe(7)
    expect(pharmacieHtml).toMatch(/<th[^>]*>\s*DCI\s*<\/th>/)
    expect(pharmacieHtml).toMatch(/<th[^>]*>\s*Forme\s*<\/th>/)
    expect(pharmacieHtml).toMatch(/<th[^>]*>\s*Dosage\s*<\/th>/)
    expect(pharmacieHtml).toMatch(/<th[^>]*>\s*Conditionnement\s*<\/th>/)
    expect(pharmacieHtml).toMatch(/<th[^>]*>\s*Quantité commandée\s*<\/th>/)
    expect(pharmacieHtml).toContain('TOTAUX')
    expect(pharmacieHtml).not.toMatch(/<th[^>]*>\s*Code\s*<\/th>/)
    expect(pharmacieHtml).not.toMatch(/<th[^>]*>\s*Catégorie\s*<\/th>/)
    expect(pharmacieHtml).not.toMatch(/prix|montant|GNF/i)
  })

  it('ne contient pas le visa DPS-DCS ni le cachet et signature', () => {
    expect(pharmacieHtml).not.toContain('Visa DPS-DCS')
    expect(pharmacieHtml).not.toContain('Cachet et signature')
    expect((pharmacieHtml.match(/class="signature"/g) ?? []).length).toBe(2)
    expect(pharmacieHtml).toContain('Pharmacien chef')
    expect(pharmacieHtml).toContain('Directeur de l’établissement')
  })
})
