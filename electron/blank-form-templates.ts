/**
 * Gabarits PDF des documents cliniques inspirés des modèles d'origine
 * (`formulaire vierge`) : en-tête/pied institutionnels classiques, champs
 * soulignés, cases à cocher, tableaux et signatures.
 *
 * Les données statiques et récupérables (identité patient, dates, HbA1c,
 * signatures, consignes, textes institutionnels) sont rendues ici et ne sont
 * plus des champs des formulaires.
 */

type AnyRecord = Record<string, any>

export interface BlankFormPatient {
  civilite?: string
  nom?: string
  prenom?: string
  date_naissance?: string
  profession?: string
  adresse?: string
  telephone?: string
  medecin_traitant?: string
  [key: string]: any
}

export interface BlankFormRenderParams {
  formData: AnyRecord
  patient?: BlankFormPatient | null
  createdAt?: string | null
  signedAt?: string | null
}

const CLASSIC_HEADER_LEFT = `
  <div>Adresses</div>
  <div>Guinée / Ville de Conakry / Tombolia</div>
  <div>Rond point T5 (Carrefour dennaboodji)</div>
  <div>Tél : 00224 621 86 41 42 / 662 22 21 07</div>
  <div>clinic.diabetoendocrinoguinnee.@gmail.com</div>
  <div>Site internet : https://cdeguinee.com/</div>`

const CLASSIC_HEADER_RIGHT = `
  <div class="inst-title">Clinique Diabète &amp; Endocrinologie</div>
  <div class="rule">---------------------------</div>
  <div>Arrêté de Création : A/2021/1891/MS/CAB/SGG du 26 Juillet 2021</div>
  <div>Arrêté d’Exploitation : A/2022/631/MS/CAB/SGG du 08 Avril 2022</div>`

const CLASSIC_FOOTER = `Clinique Diabète &amp; Endocrinologie. Guinée &gt;&gt; Conakry &gt;&gt; Tombolia &gt;&gt; Rond Point T5 &gt;&gt; Carrefour dennaboodji, derrière l’usine de tôle, en face de la mosquée Kegnekoo`

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function txt(value: unknown): string {
  if (value == null) return ''
  if (Array.isArray(value)) return value.filter(v => v != null && v !== '').map(v => txt(v)).join(', ')
  return String(value).trim()
}

/** Lit une clé plate (`constantesAdmission.glycemie`) ou imbriquée. */
function getValue(data: AnyRecord | null | undefined, key: string): unknown {
  if (!data) return undefined
  if (Object.prototype.hasOwnProperty.call(data, key)) return data[key]
  const parts = key.split('.')
  let cur: any = data
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = cur[part]
  }
  return cur
}

function val(data: AnyRecord, key: string): string {
  return txt(getValue(data, key))
}

function fmtDate(value: unknown): string {
  const s = txt(value)
  if (!s) return ''
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(s)
  if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('fr-FR')
  return s
}

function dateParts(value?: string | null): { date: string; time: string; hour: string; minute: string } {
  const d = value ? new Date(value) : new Date()
  const valid = Number.isNaN(d.getTime()) ? new Date() : d
  const date = valid.toLocaleDateString('fr-FR')
  const hh = String(valid.getHours()).padStart(2, '0')
  const mm = String(valid.getMinutes()).padStart(2, '0')
  return { date, time: `${hh}:${mm}`, hour: hh, minute: mm }
}

function patientFullName(patient?: BlankFormPatient | null): string {
  if (!patient) return ''
  return [patient.prenom, (patient.nom || '').toUpperCase()].filter(Boolean).join(' ')
}

function patientAge(patient?: BlankFormPatient | null, refDate?: string | null): string {
  if (!patient?.date_naissance) return ''
  const birth = new Date(patient.date_naissance)
  const ref = refDate ? new Date(refDate) : new Date()
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime())) return ''
  let age = ref.getFullYear() - birth.getFullYear()
  const m = ref.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && ref.getDate() < birth.getDate())) age--
  return age >= 0 ? String(age) : ''
}

function underline(value: unknown, minWidth = 120): string {
  const v = txt(value)
  if (!v) return `<span class="ul" style="min-width:${minWidth}px">&nbsp;</span>`
  return `<span class="ul" style="min-width:${minWidth}px">${esc(v)}</span>`
}

function multiLine(value: unknown, fallbackWidth = '100%'): string {
  const v = txt(value)
  if (!v) return `<span class="ul-block" style="width:${fallbackWidth}">&nbsp;</span>`
  return `<span class="ul-block" style="width:${fallbackWidth}">${esc(v).replace(/\n/g, '<br>')}</span>`
}

function classicPage(title: string, bodyHtml: string, pageClass = ''): string {
  return `<div class="classic-page ${pageClass}">
  <div class="classic-hdr">
    <div class="classic-hdr-left">${CLASSIC_HEADER_LEFT}</div>
    <div class="classic-hdr-right">${CLASSIC_HEADER_RIGHT}</div>
  </div>
  <div class="classic-main">
    ${title ? `<div class="classic-title">${esc(title)}</div>` : ''}
    ${bodyHtml}
  </div>
  <div class="classic-footer">${CLASSIC_FOOTER}</div>
</div>`
}

function classicDocumentHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<style>
  @page { size: A4 portrait; margin: 15mm 14mm 17mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #111; line-height: 1.45; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .classic-page { width: 210mm; min-height: 297mm; padding: 15mm 14mm 17mm; margin: 0 auto; background: #fff; display: flex; flex-direction: column; page-break-after: always; }
  .classic-page:last-child { page-break-after: auto; }
  .classic-hdr { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; border-bottom: 1px solid #1f2937; padding-bottom: 5px; margin-bottom: 10px; font-size: 7.8pt; line-height: 1.32; }
  .classic-hdr-left { flex: 1.15; }
  .classic-hdr-right { flex: 1; text-align: right; }
  .classic-hdr .inst-title { font-weight: 700; font-size: 9.5pt; }
  .classic-hdr .rule { letter-spacing: 1px; margin: 1px 0; }
  .classic-main { flex: 1 1 auto; }
  .classic-title { text-align: center; font-size: 14.5pt; font-weight: 700; margin: 8px 0 12px; letter-spacing: .2px; }
  .classic-footer { margin-top: 12px; padding-top: 4px; border-top: 1px solid #1f2937; font-size: 6.8pt; text-align: center; font-style: italic; }
  .line { margin: 4px 0; }
  .ul { display: inline-block; min-width: 90px; border-bottom: 1px solid #111; padding: 0 4px; line-height: 1.35; text-align: center; vertical-align: baseline; }
  .ul-block { display: inline-block; border-bottom: 1px solid #111; padding: 0 4px; min-height: 16px; vertical-align: top; line-height: 1.4; }
  .section-title { font-weight: 700; margin: 9px 0 3px; }
  .muted { color: #444; }
  .checks { display: inline-flex; gap: 18px; flex-wrap: wrap; }
  .check { display: inline-flex; align-items: center; gap: 4px; }
  .box { display: inline-block; width: 10px; height: 10px; border: 1px solid #111; text-align: center; line-height: 8px; font-size: 9pt; font-weight: 700; }
  .table { width: 100%; border-collapse: collapse; margin: 5px 0 8px; font-size: 8.5pt; }
  .table th, .table td { border: 1px solid #333; padding: 3px 5px; vertical-align: top; }
  .table th { text-align: center; font-weight: 700; }
  .two-col { display: flex; justify-content: space-between; gap: 18px; }
  .two-col > div { flex: 1; }
  .letter p { margin: 8px 0; text-align: justify; }
  .signature { margin-top: 26px; text-align: right; font-size: 9pt; line-height: 1.5; white-space: pre-line; }
  .signature .sig-line { display: inline-block; min-width: 190px; border-top: 1px solid #111; padding-top: 3px; text-align: center; }
  .ordo-line { margin: 5px 0; padding-left: 4px; }
  .ordo-qty { margin: 10px 0 12px 16px; font-weight: 700; }
  .ordo-sep { margin: 8px 0; color: #444; }
  .ordo-header-meta { display: flex; justify-content: space-between; margin: 2px 0 4px; }
  .small { font-size: 8.5pt; }
  .center { text-align: center; }
  .right { text-align: right; }
  @media screen {
    body { background: #e9ecef; padding: 12px 0; }
    .classic-page { box-shadow: 0 0 4px rgba(0,0,0,.15); }
  }
  @media print { .classic-page { width: auto; min-height: auto; padding: 0; margin: 0; box-shadow: none; } }
</style></head><body>${classicPage(title, bodyHtml)}</body></html>`
}

function multiPageDocumentHtml(title: string, bodyPages: string[]): string {
  const base = classicDocumentHtml(title, bodyPages.join(''))
  // Retire l'enveloppe mono-page et remplace par les pages fournies.
  const first = '<body>'
  const last = '</body></html>'
  const start = base.indexOf(first) + first.length
  const end = base.length - last.length
  const head = base.slice(0, start)
  const tail = base.slice(end)
  return `${head}${bodyPages.join('')}${tail}`
}

// ─── Fiche de référence patient ────────────────────────────────────────────

export function generateFicheReferenceHtml(params: BlankFormRenderParams): string {
  const d = params.formData ?? {}
  const patient = params.patient ?? {}
  const docDate = params.signedAt || params.createdAt || new Date().toISOString()
  const parts = dateParts(docDate)
  const fullName = patientFullName(patient)
  const age = patientAge(patient, docDate)
  const receivedDate = fmtDate(val(d, 'recuLe')) || parts.date
  const receivedHour = val(d, 'recuHeure') || parts.hour
  const receivedMin = parts.minute

  const constantes = (prefix: string, includeTaille: boolean): string => {
    const gly = val(d, `${prefix}.glycemie`)
    const momentRaw = val(d, `${prefix}.glycemieMoment`)
    const moment = momentRaw === 'a-jeun' ? 'à jeun' : momentRaw === 'en-pp' ? 'en PP' : momentRaw
    const ta = val(d, `${prefix}.ta`)
    const fc = val(d, `${prefix}.fc`)
    const temp = val(d, `${prefix}.temperature`)
    const sao2 = val(d, `${prefix}.sao2`)
    const cet = val(d, `${prefix}.cetonemie`)
    const cetu = val(d, `${prefix}.cetonurie`)
    const glycu = val(d, `${prefix}.glycosurie`)
    const prot = val(d, `${prefix}.proteinurie`)
    const leuco = val(d, `${prefix}.leucocyturie`)
    const poids = val(d, `${prefix}.poids`)
    const taille = val(d, `${prefix}.taille`)
    const imc = val(d, `${prefix}.imc`)
    return `<div class="line small">Glycémie : ${underline(gly, 46)} g/l ${moment ? `(${esc(moment)})` : 'à jeun /__/, en PP /__/'} — TA : ${underline(ta, 70)} mmHg — Fc : ${underline(fc, 46)} /bpm — Température : ${underline(temp, 46)} °C — SaO2 : ${underline(sao2, 46)} % — Cétonémie : ${underline(cet, 46)} mmol/l — Cétonurie : ${underline(cetu, 46)} /croix — Glycosurie : ${underline(glycu, 46)} /croix — Protéinurie : ${underline(prot, 46)} /croix — Leucocyturie : ${underline(leuco, 56)} — Poids : ${underline(poids, 46)} kg${includeTaille ? ` — Taille : ${underline(taille, 46)} m` : ''} — IMC : ${underline(imc, 46)} kg/m²</div>`
  }

  const body = `
<div class="line"><strong>Prénoms et Nom :</strong> ${underline(fullName || '', 210)} ; <strong>Age :</strong> ${underline(age, 50)} ans ; <strong>Profession :</strong> ${underline(patient.profession || '', 150)}</div>
<div class="line"><strong>Adresse de résidence (Quartier &amp; Commune) :</strong> ${underline(patient.adresse || '', 420)}</div>
<div class="line"><strong>Personne S/C :</strong> ${underline('', 160)} <strong>Quartier :</strong> ${underline('', 110)} <strong>Commune :</strong> ${underline('', 110)} <strong>Tél :</strong> ${underline('', 100)}</div>
<div class="line"><strong>Reçu le</strong> ${underline(receivedDate, 90)} ; <strong>à</strong> ${underline(receivedHour, 36)} H ${underline(receivedMin, 36)} min.</div>
<div class="line"><strong>Principaux symptômes à l’admission :</strong> ${multiLine(val(d, 'symptomesAdmission'))}</div>
<div class="line"><strong>Évolution :</strong> ${multiLine(val(d, 'evolution'))}</div>
<div class="line"><strong>Histoire de la maladie :</strong> ${multiLine(val(d, 'histoireMaladie'))}</div>
<div class="section-title">Paramètres d’admission</div>
${constantes('constantesAdmission', true)}
<div class="line"><strong>Traitement antérieur à l’admission :</strong> ${multiLine(val(d, 'traitementAnterieur'))}</div>
<div class="line"><strong>Comorbidités :</strong> ${multiLine(val(d, 'comorbidites'))}</div>
<div class="line"><strong>Particularités de l’examen clinique :</strong> ${multiLine(val(d, 'particularitesExamen'))}</div>
<div class="line"><strong>Hypothèses diagnostiques :</strong> ${multiLine(val(d, 'hypothesesDiagnostiques'))}</div>
<div class="line"><strong>Résultats examens complémentaires :</strong> ${multiLine(val(d, 'resultatsExamensComplementaires'))}</div>
<div class="line"><strong>Traitement reçu :</strong> ${multiLine(val(d, 'traitementRecu'))}</div>
<div class="line"><strong>Motif de référence :</strong> ${multiLine(val(d, 'motifReference'))}</div>
<div class="section-title">Paramètres de référence</div>
${constantes('constantesReference', false)}
<div class="line"><strong>Service destinataire :</strong> ${underline(val(d, 'serviceDestinataire'), 180)} <strong>Hôpital/Clinique :</strong> ${underline(val(d, 'hopitalClinique'), 180)}</div>
<div class="line"><strong>Médecin à qui s’adresser :</strong> ${underline(val(d, 'medecin') || patient.medecin_traitant || '', 320)}</div>
<div class="signature">
  Fait à Conakry, le ${underline(parts.date, 110)}<br>
  À ${underline(parts.hour, 38)} H ${underline(parts.minute, 38)} min<br><br>
  Le Médecin du jour / de garde
</div>`

  return classicDocumentHtml('Fiche de référence de patient', body)
}

// ─── Lettre bilan ophtalmologique & cardiologique ──────────────────────────

function checkedBox(checked: boolean, label: string): string {
  return `<span class="check"><span class="box">${checked ? 'X' : '&nbsp;'}</span>${esc(label)}</span>`
}

function hasChecked(raw: unknown, needles: string[]): boolean {
  const values = Array.isArray(raw) ? raw.map(String) : [String(raw ?? '')]
  return values.some(v => needles.some(n => v.toLowerCase().includes(n.toLowerCase())))
}

export function generateLettreBilanHtml(params: BlankFormRenderParams & { hba1c?: string | number | null; dateRealisee?: string | null }): string {
  const d = params.formData ?? {}
  const patient = params.patient ?? {}
  const docDate = params.signedAt || params.createdAt || new Date().toISOString()
  const fullName = patientFullName(patient)
  const age = patientAge(patient, docDate)
  const bilans = getValue(d, 'bilansCoches')
  const ophtalmo = hasChecked(bilans, ['ophtalmo'])
  const cardio = hasChecked(bilans, ['cardio'])
  const hba1cRaw = params.hba1c ?? val(d, 'hba1c')
  const hba1c = txt(hba1cRaw)
  const dateRealisee = fmtDate(params.dateRealisee ?? val(d, 'dateRealisee'))
  const dateLine = dateRealisee || '____/____/202__'

  const body = `<div class="letter">
  <p>Cher confrère/consoeur.</p>
  <p>Merci de recevoir Mr/Mme ${underline(fullName, 230)}, âgé(e) de ${underline(age, 50)} ans pour bilan</p>
  <p class="checks" style="margin-left:36px">${checkedBox(ophtalmo, 'Ophtalmologique')} ${checkedBox(cardio, 'Cardiologique')}</p>
  <p>dans le cadre du suivi de son diabète. HbA1c ${underline(hba1c, 70)} % réalisée le ${underline(dateLine, 110)}.</p>
  <p>Ci-joint son dernier bilan de suivi.</p>
  <p>Merci pour le retour que vous nous ferez.</p>
</div>
<div class="signature">
  Dr BAH Elhadj Zainoul<br>
  Endocrinologue
</div>`

  return classicDocumentHtml('Lettre d’adressage', body)
}

// ─── Lettre de demande d’avis ──────────────────────────────────────────────

export function generateLettreDemandeAvisHtml(params: BlankFormRenderParams): string {
  const d = params.formData ?? {}
  const patient = params.patient ?? {}
  const docDate = params.signedAt || params.createdAt || new Date().toISOString()
  const fullName = patientFullName(patient)
  const age = patientAge(patient, docDate)
  const typeRaw = val(d, 'diabeteType')
  const typeLabel = typeRaw === 'type1' ? 'Type 1' : typeRaw === 'type2' ? 'Type 2' : typeRaw === 'autre' ? 'Autre' : typeRaw
  const nature = getValue(d, 'nature')
  const consultation = hasChecked(nature, ['consultation'])
  const bilan = hasChecked(nature, ['bilan'])
  const suivi = hasChecked(nature, ['suivi'])
  const motifs = val(d, 'motifs')

  const body = `<div class="letter">
  <p>Cher confrère/consoeur.</p>
  <p>Merci de recevoir Mr/Mme ${underline(fullName, 240)}, âgé(e) de ${underline(age, 50)} ans, diabétique de type ${underline(typeLabel, 90)}, pour</p>
  <p class="checks" style="margin-left:24px">${checkedBox(consultation, 'Consultation')} ${checkedBox(bilan, 'Bilan')} ${checkedBox(suivi, 'Suivi')}</p>
  <p><strong>Motif(s) :</strong> ${multiLine(motifs)}</p>
  <p>Merci pour le retour que vous nous ferez.</p>
</div>
<div class="signature">
  Dr BAH Elhadj Zainoul<br>
  Endocrinologue
</div>`

  return classicDocumentHtml('Lettre adressage/demande d’avis', body)
}

// ─── Aides ordonnances ─────────────────────────────────────────────────────

function asRows(raw: unknown): AnyRecord[] {
  let parsed: any = raw
  if (typeof raw === 'string') {
    try { parsed = JSON.parse(raw) } catch { parsed = [] }
  }
  return Array.isArray(parsed) ? parsed.filter((r): r is AnyRecord => r && typeof r === 'object') : []
}

function chunk<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]]
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function ordoSignature(): string {
  return `<div class="signature"><span class="sig-line">Dr BAH Elhadj Zainoul<br>Spécialiste en Endocrinologie-Diabétologie-Nutrition</span></div>`
}

function buildOrdoPages(title: string, contextHtml: string, itemLines: string[], maxPerPage = 14): string[] {
  const chunks = chunk(itemLines, maxPerPage)
  return chunks.map((lines, idx) => {
    const pageTitle = idx === 0 ? title : `${title} (suite)`
    return classicPage(pageTitle, `${contextHtml}${lines.join('')}`)
  })
}

// ─── Ordonnance — patients groupés ─────────────────────────────────────────

export function generateOrdoGroupesHtml(params: BlankFormRenderParams): string {
  const d = params.formData ?? {}
  const patient = params.patient ?? {}
  const docDate = params.signedAt || params.createdAt || new Date().toISOString()
  const parts = dateParts(docDate)
  const fullName = patientFullName(patient)
  const age = patientAge(patient, docDate)
  const meds = asRows(getValue(d, 'groupesMedicaments')).filter(r => txt(r.medicament) || txt(r.posologie))
  const qty = asRows(getValue(d, 'groupesQuantites')).filter(r => txt(r.duree) || txt(r.unite))
  const dateLine = fmtDate(val(d, 'date')) || parts.date

  const medLines = meds.map((r, i) => `
    <div class="ordo-line"><strong>${i + 1}.</strong> <strong>${esc(txt(r.medicament).toUpperCase())}</strong>${txt(r.posologie) ? ` : ${esc(txt(r.posologie))}` : ''}</div>`)
  if (medLines.length === 0) {
    medLines.push(...Array.from({ length: 5 }, (_, i) => `<div class="ordo-line"><strong>${i + 1}.</strong> ${underline('', 360)}</div>`))
  }
  const qtyLines = qty.map(q => {
    const qtyText = [txt(q.duree), txt(q.unite)].filter(Boolean).join(' ')
    return `<div class="ordo-qty">Quantité suffisante pour ${underline(qtyText, 180)}</div>`
  })
  if (qtyLines.length === 0) qtyLines.push(`<div class="ordo-qty">Quantité suffisante pour ${underline('', 180)}</div>`)

  const context = `<div class="ordo-header-meta"><span></span><span>Conakry, le ${esc(dateLine)}</span></div>
<div class="line"><strong>${esc(fullName)}${age ? `, ${esc(age)} ans` : ''}</strong></div>`

  const mainPages = buildOrdoPages('ORDONNANCE MÉDICALE', context, [...medLines])
  // Ajoute les quantités et la signature sur la dernière page principale.
  const lastIdx = mainPages.length - 1
  const footerMarker = '<div class="classic-footer">'
  const footerPos = mainPages[lastIdx].lastIndexOf(footerMarker)
  const injected = qtyLines.join('\n') + ordoSignature()
  mainPages[lastIdx] = mainPages[lastIdx].slice(0, footerPos) + injected + '\n  ' + mainPages[lastIdx].slice(footerPos)

  // Page protocole optionnelle si des données de grille ou Insulatard existent.
  const hasGrid = Object.keys(d).some(k => k.startsWith('grille_') && txt(d[k]))
  const insulatardMatin = val(d, 'insulatardMatin')
  const insulatardSoir = val(d, 'insulatardSoir')
  const typeDocument = val(d, 'typeDocument')
  let protoPage = ''
  if (hasGrid || insulatardMatin || insulatardSoir || typeDocument === 'protocoleInsulinotherapie') {
    const ranges = ['<0,80', '0,80–1,29', '1,30–1,79', '1,80–2,29', '2,30–2,79', '2,80–3,29', '>3,30']
    const rowsHtml = ranges.map((range, i) => {
      const cells = [0, 1, 2].map(j => `<td>${esc(val(d, `grille_${i}_${j}`))}</td>`).join('')
      const left = i === 0 ? 'Inférieure à 0,80 g/l' : i === 6 ? 'Supérieure à 3,30 g/l' : `Entre ${ranges[i - 1] || ''} et ${range} g/l`
      return `<tr><td>${esc(left)}</td>${cells}</tr>`
    }).join('')
    protoPage = classicPage('Protocole d’insulinothérapie', `
      <div class="ordo-header-meta"><span></span><span>Conakry, le ${esc(dateLine)}</span></div>
      <div class="line"><strong>Pour ${esc(fullName)}${age ? `, ${esc(age)} ans` : ''}</strong></div>
      <p>Faire les glycémies à jeun et avant chaque repas TOUS LES JOURS et appliquer les protocoles ci-dessous selon le type d’insuline</p>
      <div class="section-title">1. Concernant insuline rapide Actrapid (= Novorapid) :</div>
      <p>Pour un objectif glycémique avant repas entre 0,80 g/l et 1,30 g/l</p>
      <table class="table"><thead><tr><th>Glycémie mesurée</th><th>Petit-déjeuner</th><th>Déjeuner</th><th>Dîner</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="section-title">2. Concernant Insuline semi-lente INSULATARD :</div>
      <div class="line">${underline(insulatardMatin, 60)} UI le matin, 1h avant petit déjeuner</div>
      <div class="line">${underline(insulatardSoir, 60)} UI le soir, 1h avant le dîner</div>
      <p>Pour un objectif à jeun entre 0,80 g/l à 1,30 g/l et avant repas entre 1 g/l à 1,60 g/l</p>
      <p class="small">- Si Glycémie à jeun inférieure à 0,80 g/l ou hypoglycémie la veille, diminuez la dose du soir de -2 UI le même jour.<br>
      - Si Glycémie à jeun est supérieure à 1,30 g/l pendant 2 jours consécutifs, augmentez la dose du soir à +2 UI.<br>
      - Si Glycémie avant dîner est supérieure à 1,60 g/l pendant 2 jours consécutifs, augmentez la dose du lendemain matin à +2 UI.</p>
      ${ordoSignature()}`)
  }

  const allPages = protoPage ? [...mainPages, protoPage] : mainPages
  return multiPageDocumentHtml('ORDONNANCE MÉDICALE', allPages)
}

// ─── Ordonnance de sortie ──────────────────────────────────────────────────

export function generateOrdoSortieHtml(params: BlankFormRenderParams): string {
  const d = params.formData ?? {}
  const patient = params.patient ?? {}
  const docDate = params.signedAt || params.createdAt || new Date().toISOString()
  const parts = dateParts(docDate)
  const fullName = patientFullName(patient)
  const age = patientAge(patient, docDate)
  const dateLine = fmtDate(val(d, 'date')) || parts.date
  const corps = val(d, 'corps')
  const medicaments = asRows(getValue(d, 'medicaments')).filter(r => txt(r.designation) || txt(r.quantite))
  const examens = asRows(getValue(d, 'examens')).filter(r => txt(r.designation) || txt(r.quantite))
  const fournitures = asRows(getValue(d, 'fournitures')).filter(r => txt(r.designation) || txt(r.quantite))
  const envoyerBilanA = val(d, 'envoyerBilanA')
  const protocolePlaie = val(d, 'protocolePlaie')

  const context = `<div class="ordo-header-meta"><span></span><span>Conakry, le ${esc(dateLine)}</span></div>
<div class="line"><strong>${esc(fullName)}${age ? `, ${esc(age)} ans` : ''}</strong></div>`
  const lines: string[] = []
  if (corps) lines.push(`<div class="ordo-line">${esc(corps).replace(/\n/g, '<br>')}</div>`)
  const renderList = (title: string, rows: AnyRecord[]): string[] => {
    if (rows.length === 0) return []
    const out = [`<div class="section-title">${esc(title)}</div>`]
    rows.forEach((r, i) => {
      out.push(`<div class="ordo-line"><strong>${i + 1}.</strong> <strong>${esc(txt(r.designation).toUpperCase())}</strong>${txt(r.quantite) ? ` : ${esc(txt(r.quantite))}` : ''}</div>`)
    })
    return out
  }
  lines.push(...renderList('Médicaments', medicaments))
  lines.push(...renderList('Examens', examens))
  lines.push(...renderList('Fournitures', fournitures))
  if (lines.length === 0) {
    lines.push(...Array.from({ length: 5 }, (_, i) => `<div class="ordo-line"><strong>${i + 1}.</strong> ${underline('', 360)}</div>`))
  }
  if (envoyerBilanA || protocolePlaie) {
    lines.push(`<div class="section-title">Suivi</div><div class="line"><strong>Envoyer le bilan à :</strong> ${underline(envoyerBilanA, 260)}</div>`)
    if (protocolePlaie) lines.push(`<div class="line"><strong>Protocole de soins de plaie :</strong> ${esc(protocolePlaie)}</div>`)
  }
  const pages = buildOrdoPages('ORDONNANCE MÉDICALE', context, lines)
  const lastIdx = pages.length - 1
  const footerMarker = '<div class="classic-footer">'
  const footerPos = pages[lastIdx].lastIndexOf(footerMarker)
  pages[lastIdx] = pages[lastIdx].slice(0, footerPos) + ordoSignature() + '\n  ' + pages[lastIdx].slice(footerPos)
  return multiPageDocumentHtml('ORDONNANCE MÉDICALE', pages)
}

// ─── Protocole : aide règles d’ajustement (rendu dans export-templates) ────

export function protocoleAdjustmentRules(isPregnant: boolean, isLente: boolean): string[] {
  if (isLente) {
    return [
      isPregnant
        ? 'Si Glycémie à jeun supérieure à 0,94 g/l pendant 3 jours consécutifs, augmentez la dose du soir à +2 UI.'
        : 'Si Glycémie à jeun supérieure à 1,30 g/l pendant 3 jours consécutifs, augmentez votre dose du soir à +2 UI.',
      isPregnant
        ? 'Si Glycémie à jeun inférieure à 0,60 g/l ou hypoglycémie la veille, diminuez la dose du soir de -2 UI le même jour.'
        : 'Si Glycémie à jeun inférieure à 0,80 g/l ou hypoglycémie la veille, diminuez votre dose du soir de -2 UI le même jour.',
    ]
  }
  return [
    isPregnant
      ? 'Si Glycémie à jeun supérieure à 0,94 g/l pendant 2 jours consécutifs, augmentez la dose du soir à +2 UI.'
      : 'Si Glycémie à jeun supérieure à 1,30 g/l pendant 2 jours consécutifs, augmentez la dose du soir à +2 UI.',
    isPregnant
      ? 'Si Glycémie avant dîner supérieure à 1,20 g/l pendant 2 jours consécutifs, augmentez la dose du lendemain matin à +2 UI.'
      : 'Si Glycémie avant dîner supérieure à 1,60 g/l pendant 2 jours consécutifs, augmentez la dose du lendemain matin à +2 UI.',
    isPregnant
      ? 'Si Glycémie à jeun inférieure à 0,60 g/l ou hypoglycémie la veille, diminuez la dose du soir de -2 UI le même jour.'
      : 'Si Glycémie à jeun inférieure à 0,80 g/l ou hypoglycémie la veille, diminuez la dose du soir de -2 UI le même jour.',
  ]
}
