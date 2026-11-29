/**
 * Source-shaped bodies for the eight seeded blank-form templates.
 *
 * The letterhead / footer / signature / title stay in `export-templates.ts`;
 * this module only owns what sits between the title and the signature.  Values
 * come from `formData` and unknown values are rendered as underscore runs, like
 * the纸质 originals.  Every fillable value keeps a `data-key` so the HTML can
 * still be checked (and, later, pre-filled) field by field.
 */

type Data = Record<string, unknown>

const LONG = '________________________________________'
const MEDIUM = '________________________'
const SHORT = '____'

function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function get(data: Data, key: string): unknown {
  if (key in data) return data[key]
  if (!key.includes('.')) return undefined
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc == null || typeof acc !== 'object') return undefined
    return (acc as Record<string, unknown>)[part]
  }, data)
}

function hasValue(value: unknown): boolean {
  if (value == null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

function display(value: unknown): string {
  if (value == null) return ''
  if (Array.isArray(value)) return value.map(display).filter(Boolean).join(', ')
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k} : ${display(v)}`)
      .join('; ')
  }
  return String(value)
}

function val(data: Data, key: string, fallback = SHORT): string {
  const text = display(get(data, key)).trim()
  return text ? esc(text) : fallback
}

/** Fillable value with a stable data-key (used by the form pre-fill and tests). */
function span(data: Data, key: string, fallback = SHORT): string {
  return `<span class="bf-rv" data-key="${esc(key)}">${val(data, key, fallback)}</span>`
}

/**
 * Source-style checkbox marker. Blank forms always show `/__/`; the chosen
 * value stays available through `data-key`/`data-value` for pre-fill and tests.
 */
function coche(data: Data, key: string, label: string, matchValue?: string): string {
  const current = get(data, key)
  let selected = false
  if (Array.isArray(current)) {
    selected = current.some((v) => matchValue != null ? String(v) === matchValue : hasValue(v))
  } else if (matchValue != null) {
    selected = hasValue(current) && String(current) === matchValue
  } else {
    selected = hasValue(current)
  }
  const checkedAttr = selected ? ' data-value="checked"' : ''
  return `<span class="bf-coche" data-key="${esc(key)}"${checkedAttr}>/__/${label ? esc(label) : ''}</span>`
}

function label(text: string): string {
  return `<span class="bf-ref-label">${esc(text)}</span>`
}

function line(content: string, cls = 'bf-ref-line'): string {
  return `<div class="${cls}">${content}</div>`
}

function ruled(count = 1): string {
  return Array.from({ length: count }, () => '<div class="bf-rule-line"></div>').join('')
}

function firstValue(data: Data, keys: string[], fallback = LONG): string {
  for (const key of keys) {
    if (hasValue(get(data, key))) return display(get(data, key))
  }
  return fallback
}

// ── 1. Fiche de référence de patient ───────────────────────────────────────

function constantes(data: Data, prefix: string, includeTaille: boolean): string {
  const k = (name: string) => `${prefix}.${name}`
  const croix = (name: string) => span(data, k(name), '___')
  const parts = [
    `Glycémie : ${span(data, k('glycemie'), '______')} g/l`,
    `à jeun ${coche(data, k('glycemieMoment'), '', 'a-jeun')}, en PP ${coche(data, k('glycemieMoment'), '', 'en-pp')}`,
    `TA : ${span(data, k('ta'), '______')} mmHg`,
    `Fc : ${span(data, k('fc'), '_____')} bpm`,
    `Température : ${span(data, k('temperature'), '___')} °C`,
    `SaO2 : ${span(data, k('sao2'), '___')} %`,
    `Cétonémie : ${span(data, k('cetonemie'), '___')} mmol/l`,
    `Cétonurie : ${croix('cetonurie')}/croix`,
    `Glycosurie : ${croix('glycosurie')}/croix`,
    `Protéinurie : ${croix('proteinurie')}/croix`,
    `Leucocyturie : ${croix('leucocyturie')}`,
    `Poids : ${span(data, k('poids'), '_____')} kg`,
  ]
  if (includeTaille) parts.push(`Taille : ${span(data, k('taille'), '____')} m`)
  parts.push(`IMC : ${span(data, k('imc'), '____')} kg/m²`)
  return parts.join(' ; ')
}

function ficheReferencePatient(data: Data): string {
  const note = (text: string, key: string, lines = 1) =>
    line(`${label(text)} : ${span(data, key, MEDIUM)}`) + ruled(lines)

  return `
    ${line(`${label('Prénoms et Nom')} : ${span(data, 'prenomsNom', MEDIUM)} ; ${label('Age')} : ${span(data, 'age', '___')} ans ; ${label('Profession')} : ${span(data, 'profession', MEDIUM)}`)}
    ${line(`${label('Adresse de résidence (Quartier & Commune)')} : ${span(data, 'adresse', LONG)}`)}
    ${line(`${label('Personne S/C')} : ${span(data, 'personneAContacter', MEDIUM)} &nbsp;${label('Quartier')} ${span(data, 'quartier', '________')} ${label('Commune')} : ${span(data, 'commune', '________')} ${label('Tél')} : ${span(data, 'tel', '__________')}`)}
    ${line(`<em>${label('Reçu le')} ${span(data, 'recuLe', '__/__/202__')} ; à ${span(data, 'recuHeure', '__H__')} min.</em>`, 'bf-ref-line bf-ref-italic')}
    ${line(`${label("Principaux symptômes à l'admission")} : ${span(data, 'symptomesAdmission', MEDIUM)}`)}
    ${ruled(1)}
    ${line(`${label('Evolution')} : ${span(data, 'evolution', MEDIUM)}`, 'bf-ref-line bf-ref-right')}
    ${note('Histoire de la maladie', 'histoireMaladie', 1)}
    ${line(`${label("Paramètres à l'admission")} : ${constantes(data, 'constantesAdmission', true)}`, 'bf-ref-line bf-ref-dense')}
    ${note("Traitement antérieur à l'admission", 'traitementAnterieur', 1)}
    ${note('Comorbidités', 'comorbidites', 1)}
    ${note("Particularités de l'examen clinique", 'particularitesExamen', 2)}
    ${note('Hypothèses diagnostiques', 'hypothesesDiagnostiques', 1)}
    ${note('Résultats examens complémentaires', 'resultatsExamensComplementaires', 2)}
    ${note('Traitement reçu', 'traitementRecu', 1)}
    ${note('Motif de référence', 'motifReference', 1)}
    ${line(`${label('Paramètres de référence')} : ${constantes(data, 'constantesReference', false)}`, 'bf-ref-line bf-ref-dense')}
    ${line(`${label('Service destinataire')} : ${span(data, 'serviceDestinataire', '____________________________')} ${label('Hôpital/Clinique')} : ${span(data, 'hopitalClinique', '____________________________')}`)}
    ${line(`${label('Médecin à qui s’adresser')} : ${span(data, 'medecin', MEDIUM)}`)}`
}

// ── 2 & 3. Lettres d'adressage ─────────────────────────────────────────────

function lettreBilanOphCardio(data: Data): string {
  const civilite = firstValue(data, ['civilite'], 'Mr/Mme')
  return `
    ${line('Cher confrère/consoeur.')}
    ${line(`Merci de recevoir ${esc(civilite)} ${span(data, 'nom', '_______________________________')}, âgé(e) de ${span(data, 'age', '___')} ans pour bilan`)}
    ${line(coche(data, 'bilansCoches', 'Ophtalmologique,', 'bilanOphtalmologique'), 'bf-lettre-indent')}
    ${line(coche(data, 'bilansCoches', 'Cardiologique,', 'bilanCardiologique'), 'bf-lettre-indent')}
    ${line(`dans le cadre du suivi de son diabète. HbA1c ${span(data, 'hba1c', '____')} % réalisée le ${span(data, 'dateRealisee', '__/__/202__')}`)}
    ${line('Ci-joint son dernier bilan de suivi.')}
    ${line('Merci pour le retour que vous nous ferez.')}`
}

function lettreDemandeAvis(data: Data): string {
  const civilite = firstValue(data, ['civilite'], 'Mr/Mme')
  return `
    ${line('Cher confrère/consoeur.')}
    ${line(`Merci de recevoir ${esc(civilite)} ${span(data, 'nom', '_______________________________')}, âgé(e) de ${span(data, 'age', '___')} ans, diabétique de type ${span(data, 'diabeteType', '___')}`)}
    ${line(`pour consultation/bilan/suivi ${coche(data, 'nature', 'Consultation', 'consultation')} ${coche(data, 'nature', 'Bilan', 'bilan')} ${coche(data, 'nature', 'Suivi', 'suivi')} ${span(data, 'naturePrecision', '________________')}`)}
    ${line(`${label('Motif(s)')} : ${span(data, 'motifs', '__________________________________________________')}`)}
    ${ruled(1)}
    ${line('Nous vous remercions de bien vouloir nous faire parvenir votre avis.')}
    ${line('Merci pour le retour que vous nous ferez.')}`
}

// ── 4 & 5. Ordonnances ─────────────────────────────────────────────────────

const GROUP_RANGES = ['<0,80', '0,80–1,29', '1,30–1,79', '1,80–2,29', '2,30–2,79', '2,80–3,29', '>3,30']
const REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner']

function insulinGrid(data: Data, keyPrefix: string, ranges: string[], staticLast: boolean): string {
  const head = `<tr><th>Glycémie mésurée</th>${REPAS.map((r) => `<th>${esc(r)}</th>`).join('')}</tr>`
  const rows = ranges.map((range, i) => {
    const cells = REPAS.map((_meal, j) => {
      const key = `${keyPrefix}${i}_${j}`
      if (staticLast && i === ranges.length - 1) {
        return `<td class="bf-proto-cell" data-key="${esc(key)}">${j === 0 ? 'Boire beaucoup d’eau et consulter' : ''}</td>`
      }
      return `<td class="bf-proto-cell" data-key="${esc(key)}">${val(data, key, '____')}</td>`
    }).join('')
    return `<tr><td class="bf-proto-range">${esc(range)}</td>${cells}</tr>`
  }).join('')
  return `<table class="bf-proto-grid">${head}${rows}</table>`
}

function quantityLine(quantity: unknown): string {
  if (!quantity || typeof quantity !== 'object') return ''
  const q = quantity as Record<string, unknown>
  return `Quantité suffisante pour ${display(q.duree) || '___'} ${display(q.unite) || '___'}`
}

/** Pale-blue ordonnance band: `NOM Prénom, age ans`, like the source documents. */
function ordoBand(data: Data, nameKeys: string[]): string {
  const name = firstValue(data, nameKeys)
  let age = display(get(data, 'age'))
  if (!age && data.patient && typeof data.patient === 'object') {
    age = display((data.patient as Record<string, unknown>).age)
  }
  return line(
    `${esc(name)}, <span class="bf-rv" data-key="age">${age ? esc(age) : '___'}</span> ans`,
    'bf-ordo-patient',
  )
}

function ordoGroupes(data: Data): string {
  const raw = Array.isArray(data.groupesMedicaments) ? data.groupesMedicaments : []
  const quantities = Array.isArray(data.groupesQuantites) ? data.groupesQuantites : []
  // The seeded schema stores medications flat; the source groups them into a
  // numbered block per quantity. Split the flat rows across those groups.
  const isFlat = raw.every((item) => !item || typeof item !== 'object'
    || !Array.isArray((item as Record<string, unknown>).medicaments))
  let groups: Array<Record<string, unknown>>
  if (isFlat && raw.length) {
    const size = Math.ceil(raw.length / Math.max(1, quantities.length))
    groups = []
    for (let i = 0; i < raw.length; i += size) {
      groups.push({ medicaments: raw.slice(i, i + size) })
    }
  } else {
    groups = raw.map((item) => {
      if (item && typeof item === 'object' && Array.isArray((item as Record<string, unknown>).medicaments)) {
        return item as Record<string, unknown>
      }
      return { medicaments: [item], quantite: (item as Record<string, unknown> | null)?.quantite }
    })
  }
  if (!groups.length) groups.push({ medicaments: [{}] })

  let number = 0
  const body = groups.map((group, index) => {
    const separator = index > 0 ? '<div class="bf-ordo-sep"></div>' : ''
    const meds = (group.medicaments as unknown[]).map((med) => {
      number += 1
      const record = med && typeof med === 'object' ? med as Record<string, unknown> : { medicament: med }
      const drug = display(record.medicament ?? record.designation)
      const posology = display(record.posologie ?? record.quantite)
      return `<div class="bf-ordo-med"><span class="bf-ordo-num">${number}.</span> <span data-key="medicament">${drug ? esc(drug) : LONG}</span> : <span data-key="posologie">${posology ? esc(posology) : '__________________'}</span></div>`
    }).join('')
    const quantity = quantityLine(group.quantite ?? quantities[index])
    return separator + meds + (quantity ? `<div class="bf-ordo-qty">${esc(quantity)}</div>` : '')
  }).join('')

  const hasGrid = data.protocoleInsulinotherapie === true
    || Object.keys(data).some((k) => k.startsWith('grille_') && hasValue(data[k]))
  const grid = hasGrid ? insulinGrid(data, 'grille_', GROUP_RANGES, false) : ''
  const hasBasal = hasValue(data.insulatardMatin) || hasValue(data.insulatardSoir)
  const basal = hasBasal
    ? `<div class="bf-ordo-basal">Insuline ISULATARD : ${span(data, 'insulatardMatin', '___')} UI le matin / ${span(data, 'insulatardSoir', '___')} UI le soir</div>`
    : ''

  return `
    ${line(`Conakry, le ${val(data, 'date', '____________')}`, 'bf-ordo-date')}
    ${ordoBand(data, ['nomPatient', 'patient', 'prenomsNom', 'nom'])}
    <div class="bf-ordo-body">${body}${grid}${basal}</div>`
}

const WOUND_CARE: Record<string, string[]> = {
  'pansement-simple': [
    'nettoyage de la plaie à l’eau savonneuse',
    'Séchage doux par tamponnement',
    'Application d’un pansement stérile simple',
    'Renouvellement du pansement selon prescription',
  ],
  'pansement-antiseptique': [
    'Nettoyage de la plaie à l’eau savonneuse',
    'Application d’un antiseptique non irritant',
    'Compression légère puis pansement stérile',
    'Surveillance quotidienne de la plaie',
  ],
  'avis-chirurgical': [
    'Nettoyage et pansement provisoire',
    'Immobilisation et surélévation du membre',
    'Avis chirurgical en urgence',
    'Surveillance des signes d’infection',
  ],
}

function ordoList(title: string, key: string, data: Data): string {
  const rows = Array.isArray(data[key]) ? data[key] as Record<string, unknown>[] : []
  const items = rows.length
    ? rows.map((row, index) => {
      const designation = display(row.designation)
      const quantity = display(row.quantite)
      return `<div class="bf-ordo-list-item" data-key="${esc(key)}.${index}">${designation ? esc(designation) : MEDIUM}${quantity ? ` — ${esc(quantity)}` : ''}</div>`
    }).join('')
  : `<div class="bf-ordo-list-item">${LONG}</div>`
  return `<div class="bf-ordo-list"><div class="bf-ref-label">${esc(title)}</div>${items}</div>`
}

function ordoSortie(data: Data): string {
  const title = firstValue(data, ['titre', 'objet', 'heading'], MEDIUM)
  const motif = firstValue(data, ['corps', 'motif'], MEDIUM)
  const woundKey = display(data.protocolePlaie)
  const steps = WOUND_CARE[woundKey]
  const stepHtml = steps
    ? `<div class="bf-ordo-steps-wrap"><div class="bf-ref-label">Soins de plaie</div><ol class="bf-ordo-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`
    : ''
  const email = hasValue(data.envoyerBilanA)
    ? `<div class="bf-ordo-email">${label('Envoyer le bilan à')} ${span(data, 'envoyerBilanA', '________________________')}</div>`
    : ''

  return `
    ${line(`Conakry, le ${val(data, 'date', '____________')}`, 'bf-ordo-date')}
    ${ordoBand(data, ['patient', 'nomPatient', 'prenomsNom', 'nom'])}
    <div class="bf-ordo-section-title">${esc(title)}</div>
    <div class="bf-ordo-motif">${label('Motif :')} <em>${esc(motif)}</em></div>
    <div class="bf-ordo-body">
      ${ordoList('Médicaments', 'medicaments', data)}
      ${ordoList('Examens', 'examens', data)}
      ${ordoList('Fournitures', 'fournitures', data)}
    </div>
    ${email}
    ${stepHtml}`
}

// ── 6. Fiche pratique HDJ ──────────────────────────────────────────────────

function table(headers: string[], rows: string[][]): string {
  return `<table class="bf-hdj-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

function fichePratiqueHdj(data: Data): string {
  const ouiNon = (key: string) => `Oui ${coche(data, key, '', 'oui')}, Non ${coche(data, key, '', 'non')}`
  return `
    ${line(`${label('Nom')} : ${span(data, 'nom', '________________')} ${label('Prénom')} : ${span(data, 'prenom', '_____________________________________')}`)}
    ${line(`${label('Sexe')} : ${coche(data, 'sexe', 'M', 'M')}, ${coche(data, 'sexe', 'F', 'F')}. ${label('Age')} : ${span(data, 'age', '_______')} ans.`)}
    ${line(`${label('Résidence')} : ${span(data, 'residence', '_______________')}, ${label('Tél')} : ${span(data, 'tel', '______________')} ${label('Date')} : ${span(data, 'date', '____/______/202__')}`)}
    ${line(`${label('Motif')} : ${coche(data, 'motif', 'Diabète', 'diabete')}, ${coche(data, 'motif', 'HTA', 'hta')}, ${label('Autres')} ${span(data, 'motifAutres', '_____')}`)}
    ${line(`${label('Poids')} : ${span(data, 'poids', '_____')} kg, ${label('Taille')} ${span(data, 'taille', '____')} m, ${label('IMC')} ${span(data, 'imc', '____')} kg/m²`)}

    <div class="bf-hdj-section"><div class="bf-hdj-title">A. Holter glycémique :</div>
      ${table(
        ['Glycémie à jeun (8h)', 'Post-prandiale 10h', 'Pré-prandiale 12h', 'Post-prandiale 16h'],
        [[1, 2, 3, 4].map((n) => `${span(data, `glycemie${n}`, '____')} g/l`)])}
    </div>

    <div class="bf-hdj-section"><div class="bf-hdj-title">B. Holter tensionnel :</div>
      ${table(['TA moyenne (mmHg)', 'FC (bpm)'], [[`${span(data, 'taSystolique', '____')} / ${span(data, 'taDiastolique', '____')}`, span(data, 'fc', '____')]])}
    </div>

    <div class="bf-hdj-section"><div class="bf-hdj-title">C. Indice de pression systolique (IPS)</div>
      ${table(['Constantes', 'droit', 'gauche'], [
        [label('TA bras (mmHg)'), span(data, 'taBrasDroit', '____'), span(data, 'taBrasGauche', '____')],
        [label('TA cheville (mmHg)'), span(data, 'taChevilleDroite', '____'), span(data, 'taChevilleGauche', '____')],
        [label('IPS'), span(data, 'ipsDroit', '____'), span(data, 'ipsGauche', '____')],
      ])}
      ${line(`${label('AOMI suspect ?')} : ${ouiNon('aomiSuspect')}`, 'bf-hdj-inline')}
    </div>

    <div class="bf-hdj-section"><div class="bf-hdj-title">D. Électrocardiogramme (ECG) :</div>
      ${line(`${label('Rythme sinusal')} : ${ouiNon('rythmeSinusal')}, Fc ${span(data, 'fcEcg', '____')} bpm.`, 'bf-hdj-inline')}
      ${line(`${label('Troubles de conduction')} : ${ouiNon('troublesConduction')} ; ${label('Troubles de repolarisation')} : ${ouiNon('troublesRepolarisation')}.`, 'bf-hdj-inline')}
    </div>

    <div class="bf-hdj-section"><div class="bf-hdj-title">E. Test d'hypotension orthostatique (HO)</div>
      ${table(['Position du patient', 'TA en mmhg', 'FC (bpm)'], [
        ['Allongée', span(data, 'ho_allongée_sys', '____') + ' / ' + span(data, 'ho_allongée_dia', '____'), span(data, 'ho_allongée_fc', '____')],
        ['Assise', span(data, 'ho_assise_sys', '____') + ' / ' + span(data, 'ho_assise_dia', '____'), span(data, 'ho_assise_fc', '____')],
        ['Débout à 1 min', span(data, 'ho_debout1min_sys', '____') + ' / ' + span(data, 'ho_debout1min_dia', '____'), span(data, 'ho_debout1min_fc', '____')],
        ['Débout à 3 min', span(data, 'ho_debout3min_sys', '____') + ' / ' + span(data, 'ho_debout3min_dia', '____'), span(data, 'ho_debout3min_fc', '____')],
      ])}
      ${line(`${label('Présence d’HO ?')} : ${ouiNon('presenceHo')}`, 'bf-hdj-inline')}
    </div>

    <div class="bf-hdj-section"><div class="bf-hdj-title">F. Bilan sanguin et urinaire : cf fiches jointes</div></div>

    <div class="bf-hdj-comments">${label('Commentaires :')}${ruled(3)}</div>
    ${line(`${label('Les prochains RDV')} : ${label('Consultation de suivi')} ${span(data, 'prochainRdv1', '____/_____/ 202__')}, ${label('HDJ')} ${span(data, 'prochainRdv2', '____/_____/ 202__')}`)}`
}

// ── 7 & 8. Protocoles d'insulinothérapie ───────────────────────────────────

const INSULINE_RANGES = [
  '<0,80', '0,80–1,00', '1,10–1,49', '1,50–1,99',
  '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
]

const ADJUSTMENT_RULES = [
  'Si Glycémie à jeun supérieure à 1,30 g/l pendant 3 jours consécutifs, augmentez votre dose du soir à +2 UI.',
  'Si Glycémie à jeun inférieure à 0,80 g/l ou hypoglycémie la veille, diminuez votre dose du soir de -2 UI le même jour.',
  'Ne jamais doubler une dose sans avis médical ; en cas de doute, contactez votre médecin.',
]

function protocoleInsuline(semiLente: boolean, data: Data): string {
  const basal = semiLente
    ? `Insuline semi-lente INSULATARD : ${span(data, 'insulatardMatin', '______')} UI le matin / ${span(data, 'insulatardSoir', '______')} UI le soir`
    : `Insuline lente : ${span(data, 'insulatardSoir', '______')} UI le soir`

  return `
    ${line(`${label('Date')} : ${span(data, 'date', '___/___/202__')} &nbsp;&nbsp; ${label('Nom et Prénoms')} : ${span(data, 'nomPrenoms', '_________________________________')}`)}
    ${line('Lisez ci-dessous attentivement', 'bf-proto-lead')}
    ${line('Concernant votre insuline rapide Actrapid (= Novorapid) :')}
    ${line('Pour un objectif glycémique avant repas entre 1,00 g/l et 1,60 g/l')}
    ${insulinGrid(data, 'dose_', INSULINE_RANGES, true)}
    ${line(basal, 'bf-proto-basal')}
    ${line('Pour un objectif à jeun entre 0,80 g/l et 1,30 g/l')}
    <div class="bf-proto-rules">${ADJUSTMENT_RULES.map((rule) => `<div>- ${esc(rule)}</div>`).join('')}</div>`
}

// ── Dispatch + consumed field bookkeeping ──────────────────────────────────

const RENDERERS: Record<string, (data: Data) => string> = {
  'fiche-reference-patient': ficheReferencePatient,
  'lettre-bilan-oph-cardio': lettreBilanOphCardio,
  'lettre-demande-avis': lettreDemandeAvis,
  'ordo-groupes': ordoGroupes,
  'ordo-sortie': ordoSortie,
  'fiche-pratique-hdj': fichePratiqueHdj,
  'protocole-insuline-lente': (data) => protocoleInsuline(false, data),
  'protocole-insuline-semi-lente': (data) => protocoleInsuline(true, data),
}

const CONSUMED: Record<string, string[]> = {
  'fiche-reference-patient': [
    'prenomsNom', 'age', 'profession', 'adresse', 'personneAContacter', 'quartier', 'commune', 'tel',
    'recuLe', 'recuHeure', 'symptomesAdmission', 'evolution', 'histoireMaladie',
    'traitementAnterieur', 'comorbidites', 'particularitesExamen', 'hypothesesDiagnostiques',
    'resultatsExamensComplementaires', 'traitementRecu', 'motifReference', 'serviceDestinataire',
    'hopitalClinique', 'medecin', 'faitAConakryLe', 'faitHeure', 'medecinGarde',
  ],
  'lettre-bilan-oph-cardio': [
    'civilite', 'nom', 'age', 'bilansCoches', 'hba1c', 'dateRealisee', 'corpsStatique', 'signatureBloc',
  ],
  'lettre-demande-avis': [
    'civilite', 'nom', 'age', 'diabeteType', 'nature', 'motifs', 'clotureStatique', 'signatureBloc',
  ],
  'ordo-groupes': [
    'date', 'nomPatient', 'age', 'typeDocument', 'groupesMedicaments', 'groupesQuantites',
    'insulatardMatin', 'insulatardSoir', 'protocoleInsulinotherapie',
  ],
  'ordo-sortie': [
    'date', 'patient', 'age', 'corps', 'titre', 'objet', 'heading', 'medicaments', 'examens',
    'fournitures', 'envoyerBilanA', 'protocolePlaie', 'signatureBloc',
  ],
  'fiche-pratique-hdj': [
    'nom', 'prenom', 'sexe', 'age', 'ageSecond', 'residence', 'tel', 'date', 'motif', 'motifAutres',
    'poids', 'taille', 'imc', 'taSystolique', 'taDiastolique', 'fc',
    'taBrasDroit', 'taBrasGauche', 'taChevilleDroite', 'taChevilleGauche', 'ipsDroit', 'ipsGauche', 'aomiSuspect',
    'rythmeSinusal', 'fcEcg', 'troublesConduction', 'troublesRepolarisation',
    'ho_allongée_sys', 'ho_allongée_dia', 'ho_allongée_fc', 'ho_assise_sys', 'ho_assise_dia', 'ho_assise_fc',
    'ho_debout1min_sys', 'ho_debout1min_dia', 'ho_debout1min_fc',
    'ho_debout3min_sys', 'ho_debout3min_dia', 'ho_debout3min_fc', 'presenceHo',
    'bilanStatique', 'commentaires', 'prochainRdv1', 'prochainRdv2',
  ].concat([1, 2, 3, 4].map((n) => `glycemie${n}`)),
  'protocole-insuline-lente': [
    'typeInsuline', 'date', 'nomPrenoms', 'consignes', 'insulatardSoir', 'reglesStatiques',
  ],
  'protocole-insuline-semi-lente': [
    'typeInsuline', 'date', 'nomPrenoms', 'consignes', 'insulatardMatin', 'insulatardSoir', 'reglesStatiques',
  ],
}

const CONSUMED_PREFIXES: Record<string, string[]> = {
  'fiche-reference-patient': ['constantesAdmission.', 'constantesReference.'],
  'ordo-groupes': ['grille_', 'range_'],
  'protocole-insuline-lente': ['dose_', 'range_', 'grille_'],
  'protocole-insuline-semi-lente': ['dose_', 'range_', 'grille_'],
}

export function isKnownBlankFormBody(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(RENDERERS, code)
}

/** True when the source-shaped body already renders this schema field. */
export function isBodyField(code: string, key: string): boolean {
  return (CONSUMED[code] ?? []).includes(key)
    || (CONSUMED_PREFIXES[code] ?? []).some((prefix) => key.startsWith(prefix))
}

export function renderBlankFormBody(code: string, formData: Data): string {
  const renderer = RENDERERS[code]
  if (!renderer) return ''
  return `<div class="bf-body bf-body-${esc(code)}">${renderer(formData)}</div>`
}

/** Source-like body styles, injected into the blank-form HTML `<style>` block. */
export const BLANK_FORM_BODY_CSS = `
  .bf-body { font-size: 10pt; line-height: 1.35; }
  .bf-ref-line { margin: 3px 0 5px; }
  .bf-ref-label { font-weight: 700; }
  .bf-ref-italic, .bf-ref-italic .bf-rv { font-style: italic; }
  .bf-ref-right { text-align: right; }
  .bf-ref-dense { font-size: 9pt; line-height: 1.3; }
  .bf-rule-line { border-bottom: 1px solid #6b6b6b; height: 11px; margin: 3px 0 6px; }
  .bf-rv { white-space: nowrap; }
  .bf-coche { display: inline-block; }
  .bf-lettre-body { margin-top: 10px; }
  .bf-lettre-indent { padding-left: 80px; }
  .bf-ordo-date { text-align: right; font-style: italic; font-weight: 700; margin: 6px 0 18px; }
  .bf-ordo-patient { background: #e3edfa; padding: 6px 8px; font-weight: 700; margin-bottom: 10px; }
  .bf-ordo-body { margin-top: 6px; }
  .bf-ordo-med { margin: 4px 0; }
  .bf-ordo-num { display: inline-block; min-width: 18px; }
  .bf-ordo-sep { width: 110px; border-top: 1px dashed #666; margin: 14px 0; }
  .bf-ordo-qty { margin: 12px 0 2px 32px; font-style: italic; }
  .bf-ordo-basal { margin-top: 12px; }
  .bf-ordo-section-title { font-size: 16pt; font-weight: 700; margin: 26px 0 24px; }
  .bf-ordo-motif { margin: 10px 0 18px; font-style: italic; }
  .bf-ordo-list { margin: 8px 0; }
  .bf-ordo-list-item { margin: 3px 0 3px 16px; }
  .bf-ordo-email { margin-top: 16px; }
  .bf-ordo-steps-wrap { margin-top: 16px; }
  .bf-ordo-steps { margin: 4px 0 0 20px; padding: 0; }
  .bf-hdj-section { margin: 10px 0; break-inside: avoid; }
  .bf-hdj-title { font-weight: 700; margin-bottom: 4px; }
  .bf-hdj-inline { margin: 2px 0; }
  .bf-hdj-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9pt; }
  .bf-hdj-table th, .bf-hdj-table td { border: 1px solid #999; padding: 3px 5px; text-align: left; }
  .bf-hdj-comments { margin-top: 14px; }
  .bf-proto-lead { font-weight: 700; margin-top: 12px; }
  .bf-proto-grid { width: 100%; border-collapse: collapse; margin: 10px 0; table-layout: fixed; font-size: 9pt; }
  .bf-proto-grid th, .bf-proto-grid td { border: 1px solid #777; padding: 4px 5px; height: 20px; }
  .bf-proto-grid th { font-weight: 700; }
  .bf-proto-range { white-space: nowrap; }
  .bf-proto-basal { margin: 12px 0 6px; font-weight: 700; }
  .bf-proto-rules { font-style: italic; font-size: 9pt; margin-top: 4px; }
  .bf-proto-rules div { margin: 2px 0; }
  /* Source letters keep a wide gap before the signature block. */
  .bf-body-lettre-bilan-oph-cardio, .bf-body-lettre-demande-avis { min-height: 300px; }
  .bf-body-lettre-bilan-oph-cardio .bf-ref-line,
  .bf-body-lettre-demande-avis .bf-ref-line { line-height: 1.5; margin-bottom: 8px; }
  /* The source ordonnance shows the date once, at the top of the body. */
  .bf-body-ordo-groupes + .bf-signature > div:first-child,
  .bf-body-ordo-sortie + .bf-signature > div:first-child { display: none; }
`
