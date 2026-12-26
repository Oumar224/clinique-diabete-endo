export interface HdjTaMesure {
  id: string
  systolique: number | null
  diastolique: number | null
  fc: number | null
}

export interface HdjBilanResult {
  parameterName: string
  value: string
  unit?: string
}

export interface HdjDernierExamenSang {
  requestId: number | null
  date: string | null
  examName?: string
  results: HdjBilanResult[]
}

export interface HdjChartSeries {
  name: string
  color: string
  values: Array<number | null>
}

export interface HdjChartData {
  title: string
  labels: string[]
  series: HdjChartSeries[]
}

export interface HdjGraphiques {
  ta?: HdjChartData
  fc?: HdjChartData
  glycemie?: HdjChartData
  bio?: HdjChartData
}

export interface HdjMoyennes {
  systolique: number | null
  diastolique: number | null
  fc: number | null
}

export interface HdjHistoryEntry {
  date: string
  formData: Record<string, any>
}

export interface HdjDerived {
  imc: number | null
  taMoyenneJour: HdjMoyennes
  taMoyenneHistorique: HdjMoyennes
  ipsDroit: number | null
  ipsGauche: number | null
  aomiSuspect: string
  presenceHo: string
  observationHo: string
  graphiques: HdjGraphiques
}

export const HO_POSITIONS = [
  { slug: 'allongée', label: 'Allongée', sysKey: 'ho_allongée_sys', diaKey: 'ho_allongée_dia', fcKey: 'ho_allongée_fc' },
  { slug: 'assise', label: 'Assise', sysKey: 'ho_assise_sys', diaKey: 'ho_assise_dia', fcKey: 'ho_assise_fc' },
  { slug: 'debout1min', label: 'Debout 1 min', sysKey: 'ho_debout1min_sys', diaKey: 'ho_debout1min_dia', fcKey: 'ho_debout1min_fc' },
  { slug: 'debout3min', label: 'Debout 3 min', sysKey: 'ho_debout3min_sys', diaKey: 'ho_debout3min_dia', fcKey: 'ho_debout3min_fc' },
] as const

const HO_COMPARE_POSITIONS = [
  { label: 'Assise', sysKey: 'ho_assise_sys', diaKey: 'ho_assise_dia' },
  { label: 'Debout 1 min', sysKey: 'ho_debout1min_sys', diaKey: 'ho_debout1min_dia' },
  { label: 'Debout 3 min', sysKey: 'ho_debout3min_sys', diaKey: 'ho_debout3min_dia' },
] as const

let taRowSeq = 0

export function makeHdjTaMesure(init: Partial<HdjTaMesure> = {}): HdjTaMesure {
  taRowSeq += 1
  return {
    id: init.id || 'ta-' + taRowSeq + '-' + Math.random().toString(36).slice(2, 7),
    systolique: parseHdjNumber(init.systolique),
    diastolique: parseHdjNumber(init.diastolique),
    fc: parseHdjNumber(init.fc),
  }
}

export function parseHdjNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const raw = typeof value === 'string' ? value.replace(',', '.').trim() : value
  if (raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function averageHdjValues(values: unknown[]): number | null {
  const nums = values.map(parseHdjNumber).filter((n): n is number => n !== null)
  if (nums.length === 0) return null
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100
}

export function computeHdjImc(poids: unknown, taille: unknown): number | null {
  const p = parseHdjNumber(poids)
  const t = parseHdjNumber(taille)
  if (p == null || t == null || p <= 0 || t <= 0) return null
  return Math.round((p / Math.pow(t / 100, 2)) * 10) / 10
}

export function defaultHdjFormData(): Record<string, any> {
  return {
    date: '',
    motif: '',
    motifAutre: '',
    poids: null,
    taille: null,
    imc: null,
    plaintesDuJour: '',
    traitementActuel: '',
    examenPhysique: '',
    glycemie1: null,
    glycemie2: null,
    glycemie3: null,
    glycemie4: null,
    taMesures: [makeHdjTaMesure()],
    taSystolique: null,
    taDiastolique: null,
    fc: null,
    taBrasDroit: null,
    taBrasGauche: null,
    taChevilleDroite: null,
    taChevilleGauche: null,
    ipsDroit: null,
    ipsGauche: null,
    aomiSuspect: '',
    rythmeSinusal: '',
    fcEcg: null,
    troublesConduction: '',
    troublesRepolarisation: '',
    commentaireEnvoyerEcg: '',
    ho_allongée_sys: null,
    ho_allongée_dia: null,
    ho_allongée_fc: null,
    ho_assise_sys: null,
    ho_assise_dia: null,
    ho_assise_fc: null,
    ho_debout1min_sys: null,
    ho_debout1min_dia: null,
    ho_debout1min_fc: null,
    ho_debout3min_sys: null,
    ho_debout3min_dia: null,
    ho_debout3min_fc: null,
    presenceHo: '',
    observationHo: '',
    bilanStatique: 'Glycémie à jeun — HbA1c — Créatininémie — Urée — Ionogramme sanguin — NFS — Bilan lipidique — ECBU — Protéinurie — Glycosurie',
    dernierExamenSang: { requestId: null, date: null, results: [] },
    commentaireBilanSanguin: '',
    commentaires: '',
    prochainRdv1: '',
    prochainRdv2: '',
    taMoyenneJour: { systolique: null, diastolique: null, fc: null },
    taMoyenneHistorique: { systolique: null, diastolique: null, fc: null },
    graphiques: {},
  }
}

export function normalizeHdjFormData(raw: Record<string, any> | null | undefined): Record<string, any> {
  const base = defaultHdjFormData()
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const out: Record<string, any> = { ...base, ...src }
  const rows = Array.isArray(src.taMesures)
    ? src.taMesures.filter((r: any) => r && typeof r === 'object').map((r: any) => makeHdjTaMesure(r))
    : []
  if (rows.length > 0) {
    out.taMesures = rows
  } else if (parseHdjNumber(src.taSystolique) !== null || parseHdjNumber(src.taDiastolique) !== null || parseHdjNumber(src.fc) !== null) {
    out.taMesures = [makeHdjTaMesure({ systolique: src.taSystolique, diastolique: src.taDiastolique, fc: src.fc })]
  } else {
    out.taMesures = [makeHdjTaMesure()]
  }
  const lastExam = src.dernierExamenSang && typeof src.dernierExamenSang === 'object' ? src.dernierExamenSang : {}
  out.dernierExamenSang = {
    requestId: lastExam.requestId ?? null,
    date: lastExam.date ?? null,
    examName: lastExam.examName,
    results: Array.isArray(lastExam.results) ? lastExam.results : [],
  }
  out.graphiques = src.graphiques && typeof src.graphiques === 'object' && !Array.isArray(src.graphiques) ? src.graphiques : {}
  return out
}

export function getHdjTaMesures(data: Record<string, any> | null | undefined): HdjTaMesure[] {
  if (!data) return []
  if (Array.isArray(data.taMesures) && data.taMesures.length > 0) {
    return data.taMesures.filter((r: any) => r && typeof r === 'object')
  }
  if (parseHdjNumber(data.taSystolique) !== null || parseHdjNumber(data.taDiastolique) !== null || parseHdjNumber(data.fc) !== null) {
    return [{ id: 'legacy', systolique: parseHdjNumber(data.taSystolique), diastolique: parseHdjNumber(data.taDiastolique), fc: parseHdjNumber(data.fc) }]
  }
  return []
}

export function computeHdjTaMoyennes(data: Record<string, any> | null | undefined): HdjMoyennes {
  const rows = getHdjTaMesures(data)
  return {
    systolique: averageHdjValues(rows.map(r => r.systolique)),
    diastolique: averageHdjValues(rows.map(r => r.diastolique)),
    fc: averageHdjValues(rows.map(r => r.fc)),
  }
}

export function computeHdjIps(bras: unknown, cheville: unknown): number | null {
  const b = parseHdjNumber(bras)
  const c = parseHdjNumber(cheville)
  if (b == null || c == null || b <= 0 || c <= 0) return null
  return Math.round((b / c) * 100) / 100
}

export function computeHdjAomi(ipsDroit: unknown, ipsGauche: unknown): string {
  const values = [parseHdjNumber(ipsDroit), parseHdjNumber(ipsGauche)].filter((v): v is number => v !== null)
  if (values.length === 0) return ''
  return values.some(v => v < 0.8) ? 'Oui' : 'Non'
}

export function computeHdjHo(data: Record<string, any>): { presenceHo: string; observationHo: string } {
  const baseSys = parseHdjNumber(data?.ho_allongée_sys)
  const baseDia = parseHdjNumber(data?.ho_allongée_dia)
  let maxAbs = 0
  let maxSigned = 0
  let maxLabel = ''
  let comparable = false
  for (const pos of HO_COMPARE_POSITIONS) {
    const sys = parseHdjNumber(data?.[pos.sysKey])
    const dia = parseHdjNumber(data?.[pos.diaKey])
    if (baseSys !== null && sys !== null) {
      comparable = true
      const delta = sys - baseSys
      if (Math.abs(delta) > maxAbs) { maxAbs = Math.abs(delta); maxSigned = delta; maxLabel = pos.label + ' — TA systolique' }
    }
    if (baseDia !== null && dia !== null) {
      comparable = true
      const delta = dia - baseDia
      if (Math.abs(delta) > maxAbs) { maxAbs = Math.abs(delta); maxSigned = delta; maxLabel = pos.label + ' — TA diastolique' }
    }
  }
  if (!comparable) return { presenceHo: '', observationHo: '' }
  if (maxAbs > 20) {
    return {
      presenceHo: 'Oui',
      observationHo: 'Variation max ' + (maxSigned > 0 ? '+' : '') + maxSigned + ' mmHg (' + maxLabel + ')',
    }
  }
  return { presenceHo: 'Non', observationHo: 'Aucune variation > 20 mmHg' }
}

export function computeHdjHistoriqueMoyennes(history: HdjHistoryEntry[]): HdjMoyennes {
  const sys: number[] = []
  const dia: number[] = []
  const fc: number[] = []
  for (const entry of history ?? []) {
    const avg = computeHdjTaMoyennes(entry?.formData)
    if (avg.systolique !== null) sys.push(avg.systolique)
    if (avg.diastolique !== null) dia.push(avg.diastolique)
    if (avg.fc !== null) fc.push(avg.fc)
  }
  return {
    systolique: averageHdjValues(sys),
    diastolique: averageHdjValues(dia),
    fc: averageHdjValues(fc),
  }
}

export function computeHdjGlycemieMoyenne(data: Record<string, any>): number | null {
  return averageHdjValues([data?.glycemie1, data?.glycemie2, data?.glycemie3, data?.glycemie4])
}

/** Sélectionne la demande d'examen de type « sang » la plus récente. */
export function pickLatestBloodRequest(requests: any[]): any | null {
  const candidates = (requests ?? []).filter((r: any) => {
    if (!r) return false
    const type = String(r.type ?? r.prescriptionType ?? '').toLowerCase()
    const prelevement = String(r.prelevementType ?? r.prelevement_type ?? '').toLowerCase()
    return type === 'laboratoire' && prelevement.includes('sang')
  })
  if (candidates.length === 0) return null
  const dateOf = (r: any): string => String(r.realizedAt ?? r.realized_at ?? r.validatedAt ?? r.plannedDate ?? r.planned_date ?? r.createdAt ?? r.created_at ?? '')
  return candidates.slice().sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0]
}

export function mapBloodExamResults(request: any, results: any[]): HdjDernierExamenSang {
  const dateRaw = request?.realizedAt ?? request?.realized_at ?? request?.validatedAt ?? request?.plannedDate ?? request?.planned_date ?? request?.createdAt ?? request?.created_at ?? null
  const examName = (results ?? []).map((r: any) => r?.examName).find(Boolean) || request?.examName || request?.label || ''
  return {
    requestId: request?.id != null ? Number(request.id) : null,
    date: dateRaw ? String(dateRaw).slice(0, 10) : null,
    examName: examName || undefined,
    results: (results ?? [])
      .filter((r: any) => r && String(r.value ?? '').trim() !== '')
      .map((r: any) => ({
        parameterName: String(r.parameterName ?? r.parameter_name ?? r.examName ?? 'Résultat'),
        value: String(r.value),
        unit: r.parameterUnit ?? r.parameter_unit ?? undefined,
      })),
  }
}

export function buildHdjGraphiques(current: Record<string, any>, history: HdjHistoryEntry[]): HdjGraphiques {
  const points: Array<{ date: string; data: Record<string, any> }> = []
  for (const entry of history ?? []) {
    const d = String(entry?.date ?? entry?.formData?.date ?? '').slice(0, 10) || '—'
    points.push({ date: d, data: entry?.formData ?? {} })
  }
  const currentHasData = getHdjTaMesures(current).some(r => r.systolique !== null || r.diastolique !== null || r.fc !== null)
    || computeHdjGlycemieMoyenne(current) !== null
    || [1, 2, 3, 4].some(i => parseHdjNumber(current?.['glycemie' + i]) !== null)
  if (currentHasData) {
    const d = String(current?.date ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10)
    points.push({ date: d, data: current })
  }
  points.sort((a, b) => a.date.localeCompare(b.date))
  const labels = points.map(p => p.date)
  const taAvg = points.map(p => computeHdjTaMoyennes(p.data))
  const glyAvg = points.map(p => computeHdjGlycemieMoyenne(p.data))
  const graphiques: HdjGraphiques = {}

  if (taAvg.some(v => v.systolique !== null || v.diastolique !== null)) {
    graphiques.ta = {
      title: 'TA moyenne (mmHg)',
      labels,
      series: [
        { name: 'TA systolique', color: '#0E6B6A', values: taAvg.map(v => v.systolique) },
        { name: 'TA diastolique', color: '#C8A24A', values: taAvg.map(v => v.diastolique) },
      ],
    }
  }
  if (taAvg.some(v => v.fc !== null)) {
    graphiques.fc = {
      title: 'FC moyenne (bpm)',
      labels,
      series: [{ name: 'FC', color: '#1A5FB4', values: taAvg.map(v => v.fc) }],
    }
  }
  if (glyAvg.some(v => v !== null)) {
    graphiques.glycemie = {
      title: 'Glycémie moyenne (g/L)',
      labels,
      series: [{ name: 'Glycémie', color: '#B42318', values: glyAvg }],
    }
  }
  const bioResults = Array.isArray(current?.dernierExamenSang?.results) ? current.dernierExamenSang.results : []
  const bioNumeric = bioResults
    .map((r: any) => ({ name: String(r.parameterName ?? ''), value: parseHdjNumber(String(r.value ?? '').replace(',', '.')) }))
    .filter((r: any) => r.name && r.value !== null)
    .slice(0, 10)
  if (bioNumeric.length > 0) {
    graphiques.bio = {
      title: 'Dernier bilan sanguin (valeurs)',
      labels: bioNumeric.map((r: any) => r.name),
      series: [{ name: 'Valeur', color: '#6B21A8', values: bioNumeric.map((r: any) => r.value) }],
    }
  }
  return graphiques
}

export function computeHdjDerived(data: Record<string, any>, history: HdjHistoryEntry[]): HdjDerived {
  const ipsDroit = computeHdjIps(data?.taBrasDroit, data?.taChevilleDroite)
  const ipsGauche = computeHdjIps(data?.taBrasGauche, data?.taChevilleGauche)
  const ho = computeHdjHo(data)
  return {
    imc: computeHdjImc(data?.poids, data?.taille),
    taMoyenneJour: computeHdjTaMoyennes(data),
    taMoyenneHistorique: computeHdjHistoriqueMoyennes(history),
    ipsDroit,
    ipsGauche,
    aomiSuspect: computeHdjAomi(ipsDroit, ipsGauche),
    presenceHo: ho.presenceHo,
    observationHo: ho.observationHo,
    graphiques: buildHdjGraphiques(data, history),
  }
}

