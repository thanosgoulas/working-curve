export type Row = { id: number; time: string; values: string; include: boolean; noFilm?: boolean }
export const GOOD_N = 5

/** Number format for typed values: decimal point (74.5, 73.2) or decimal comma (74,5; 73,2) */
export const numFmt = { comma: false }
const tokens = (s: string) => (numFmt.comma ? s.split(/[\s;]+/) : s.split(/[\s,;]+/)).map(x => x.trim()).filter(Boolean)
const toNum = (x: string) => Number(numFmt.comma ? x.replace(',', '.') : x)
export function parseNums(s: string): number[] {
  return tokens(s).map(toNum).filter(v => Number.isFinite(v))
}
export function badTokens(s: string): boolean {
  return tokens(s).some(x => !Number.isFinite(toNum(x)))
}
/** Write a list of numbers in the current typed format */
export function serializeVals(v: number[], comma = numFmt.comma): string {
  return comma ? v.map(x => String(x).replace('.', ',')).join('; ') : v.join(', ')
}
export function mean(a: number[]) { return a.reduce((s, v) => s + v, 0) / a.length }
export function sd(a: number[]) {
  if (a.length < 2) return NaN
  const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1))
}

export type Group = {
  id: number; t: number; E: number; lnE: number; n: number; mean: number; sd: number; cov: number
  vals: number[]; good: boolean; include: boolean; valid: boolean
  /** no film formed at this exposure (ticked, or every value entered as 0) */
  noFilm: boolean; zeros: number
}
export function groups(rows: Row[], I: number): Group[] {
  return rows.map(r => {
    const t = Number(r.time), all = parseNums(r.values)
    const zeros = all.filter(v => v === 0).length
    const v = all.filter(x => x !== 0) // a 0 is a film that did not form, not a cure depth
    const noFilm = !!r.noFilm || (all.length > 0 && v.length === 0)
    const E = I * t
    const m = v.length ? mean(v) : NaN, s = sd(v)
    const tOk = Number.isFinite(t) && t > 0 && I > 0
    const valid = tOk && !noFilm && v.length > 0
    return { id: r.id, t, E, lnE: tOk ? Math.log(E) : NaN, n: v.length,
      mean: noFilm ? NaN : m, sd: noFilm ? NaN : s, cov: !noFilm && m ? (s / m) * 100 : NaN, vals: noFilm ? [] : v,
      good: v.length >= GOOD_N, include: r.include, valid, noFilm: noFilm && tOk, zeros }
  })
}

export type NoFilmCheck = { level: 'good' | 'poor'; maxE: number; note: string } | null
/** Exposures that gave no film put a lower bound on Ec. */
export function noFilmCheck(gs: Group[], Ec: number | undefined): NoFilmCheck {
  const nf = gs.filter(g => g.noFilm)
  if (!nf.length || Ec === undefined || !Number.isFinite(Ec)) return null
  const maxE = Math.max(...nf.map(g => g.E))
  if (Ec >= maxE) return { level: 'good', maxE, note: `No film formed up to ${maxE.toFixed(1)} mJ/cm², and the fitted E_c (${Ec.toFixed(2)}) is above that — consistent.` }
  return { level: 'poor', maxE, note: `No film formed at ${maxE.toFixed(1)} mJ/cm², but the fitted E_c is only ${Ec.toFixed(2)} mJ/cm². The low end of the curve is not on the line (often oxygen inhibition): try excluding the shortest exposures that did cure, or remeasure them.` }
}

export type FitMode = 'means' | 'raw'
export type Fit = {
  n: number; Dp: number; b: number; lnEc: number; Ec: number; r2: number
  seDp: number; seLnEc: number; EcLo: number; EcHi: number
  mode: FitMode; nGroups: number; nFilms: number
  Emin: number; Emax: number; CDmin: number; CDmax: number
}

type LS = { n: number; slope: number; b: number; r2: number; SSE: number; Sxx: number; xb: number }
/** Ordinary least squares y = slope·x + b */
export function ols(xs: number[], ys: number[]): LS | null {
  const n = xs.length
  if (n < 2) return null
  const xb = mean(xs), yb = mean(ys)
  const Sxx = xs.reduce((s, x) => s + (x - xb) ** 2, 0)
  if (Sxx === 0) return null
  const Sxy = xs.reduce((s, x, i) => s + (x - xb) * (ys[i] - yb), 0)
  const slope = Sxy / Sxx, b = yb - slope * xb
  const SSE = ys.reduce((s, y, i) => s + (y - (slope * xs[i] + b)) ** 2, 0)
  const SST = ys.reduce((s, y) => s + (y - yb) ** 2, 0)
  return { n, slope, b, r2: SST > 0 ? 1 - SSE / SST : 1, SSE, Sxx, xb }
}

/** Jacobs fit CD = Dp lnE − Dp lnEc on included exposure times.
 *  mode 'means': one point per exposure time (mean CD).  mode 'raw': every film (as NIST ILS, LINEST on raw data). */
export function fit(gs: Group[], mode: FitMode = 'means'): Fit | null {
  const p = gs.filter(g => g.valid && g.include)
  if (p.length < 2) return null
  const xs: number[] = [], ys: number[] = []
  for (const g of p) {
    if (mode === 'raw') for (const v of g.vals) { xs.push(g.lnE); ys.push(v) }
    else { xs.push(g.lnE); ys.push(g.mean) }
  }
  const L = ols(xs, ys)
  if (!L) return null
  const { n, slope: Dp, b, r2, SSE, Sxx, xb } = L
  const lnEc = -b / Dp, Ec = Math.exp(lnEc)
  let seDp = NaN, seLnEc = NaN
  if (n > 2) {
    const s2 = SSE / (n - 2)
    seDp = Math.sqrt(s2 / Sxx)
    seLnEc = Math.sqrt(s2 / (Dp * Dp) * (1 / n + (lnEc - xb) ** 2 / Sxx))
  }
  const Es = p.map(g => g.E), CDs = p.flatMap(g => mode === 'raw' ? g.vals : [g.mean])
  return { n, Dp, b, lnEc, Ec, r2, seDp, seLnEc, EcLo: Math.exp(lnEc - seLnEc), EcHi: Math.exp(lnEc + seLnEc),
    mode, nGroups: p.length, nFilms: p.reduce((s, g) => s + g.n, 0),
    Emin: Math.min(...Es), Emax: Math.max(...Es), CDmin: Math.min(...CDs), CDmax: Math.max(...CDs) }
}

/** Linear-region finder: the longest run of consecutive exposure times (sorted by E, at least 3)
 *  whose fit has R² ≥ threshold. Ties go to the higher R². Returns the ids to include, or null. */
export function findLinear(gs: Group[], mode: FitMode = 'means', threshold = 0.99): { ids: number[]; r2: number } | null {
  const v = gs.filter(g => g.valid && Number.isFinite(g.mean)).sort((a, b) => a.lnE - b.lnE)
  let best: { ids: number[]; r2: number } | null = null
  for (let i = 0; i < v.length; i++) for (let j = i + 2; j < v.length; j++) {
    const run = v.slice(i, j + 1)
    const xs: number[] = [], ys: number[] = []
    for (const g of run) {
      if (mode === 'raw') for (const y of g.vals) { xs.push(g.lnE); ys.push(y) }
      else { xs.push(g.lnE); ys.push(g.mean) }
    }
    const L = ols(xs, ys)
    if (!L || L.slope <= 0 || L.r2 < threshold) continue
    if (!best || run.length > best.ids.length || (run.length === best.ids.length && L.r2 > best.r2))
      best = { ids: run.map(g => g.id), r2: L.r2 }
  }
  return best
}

export type FitQuality = { level: 'good' | 'warn' | 'poor'; label: string; note: string }
// Basic working-curve model valid only for R2 >= 0.98
export function fitQuality(r2: number): FitQuality {
  if (r2 >= 0.99) return { level: 'good', label: 'Good', note: 'R² ≥ 0.99: strong linear trend' }
  if (r2 >= 0.98) return { level: 'warn', label: 'Acceptable', note: '0.98 ≤ R² < 0.99: linear trend holds, with some scatter' }
  return { level: 'poor', label: 'Not acceptable', note: 'R² < 0.98: no longer a linear trend, so the basic working-curve model is not valid for this data' }
}

// Coefficient of variation bands for replicate film thickness (%)
export function covLevel(cov: number): 'good' | 'warn' | 'poor' | null {
  if (!Number.isFinite(cov)) return null
  return cov <= 5 ? 'good' : cov <= 10 ? 'warn' : 'poor'
}

// Exposure spacing check. The fit is linear in ln E, so points should be evenly spaced in ln E
// (constant ratio between successive exposures) and span a wide enough range.
export type Spacing = { level: 'good' | 'warn' | 'poor'; label: string; note: string; span: number; ratio: number }
export function spacing(gs: Group[]): Spacing | null {
  const x = [...new Set(gs.filter(g => g.valid && g.include).map(g => +g.lnE.toFixed(6)))].sort((a, b) => a - b)
  if (x.length < 3) return null
  const gaps = x.slice(1).map((v, i) => v - x[i])
  const ratio = Math.max(...gaps) / Math.min(...gaps)
  const span = x[x.length - 1] - x[0]
  const factor = Math.exp(span)
  if (span < Math.log(5))
    return { level: 'poor', label: 'Range too narrow', note: `Longest/shortest exposure = ${factor.toFixed(1)}×. Aim for at least 5×, ideally 8–10×.`, span, ratio }
  if (ratio > 3)
    return { level: 'warn', label: 'Uneven', note: `Points crowd together in ln E (largest gap ${ratio.toFixed(1)}× the smallest). Multiply exposure time by a constant factor rather than adding a constant step.`, span, ratio }
  if (ratio > 2)
    return { level: 'warn', label: 'Fairly even', note: `Largest gap in ln E is ${ratio.toFixed(1)}× the smallest. A constant ratio between exposure times would spread the points evenly.`, span, ratio }
  return { level: 'good', label: 'Even', note: `Evenly spread in ln E over a ${factor.toFixed(1)}× range of exposure.`, span, ratio }
}

/** Geometric series of exposure times between tMin and tMax, rounded to 2 significant figures */
export function planTimes(tMin: number, tMax: number, n: number): number[] {
  if (!(tMin > 0 && tMax > tMin && n >= 2)) return []
  n = Math.min(Math.round(n), 12) // same limit as the Levels box
  const r = Math.pow(tMax / tMin, 1 / (n - 1))
  return Array.from({ length: n }, (_, i) => +(tMin * Math.pow(r, i)).toPrecision(2))
}

/** Exposure needed for a target cure depth (inverse Jacobs): E = Ec·exp(CD/Dp) */
export type LayerPlan = {
  ratio: number; CD: number; E: number; t: number
  overcure: number       // CD − h (µm): depth the light cures into the layer below
  interfaceX: number     // dose at the layer interface ÷ Ec = exp((CD − h)/Dp)
  layersReached: number  // previous layers that receive curing light (CD/h − 1, rounded up)
  cumulativeX: number    // total dose a buried interface collects from all layers above ÷ Ec
  inRange: boolean; beyond4Dp: boolean
}
export function layerPlan(h: number, ratio: number, Dp: number, Ec: number, I: number, CDmin: number, CDmax: number): LayerPlan | null {
  if (!(h > 0 && ratio > 0 && Dp > 0 && Ec > 0 && I > 0)) return null
  const CD = h * ratio, E = Ec * Math.exp(CD / Dp), q = Math.exp(-h / Dp)
  return {
    ratio, CD, E, t: E / I, overcure: CD - h,
    interfaceX: Math.exp((CD - h) / Dp),
    layersReached: Math.max(0, Math.ceil(ratio - 1 - 1e-9)),
    // a buried interface sits k·h below the surface of each later layer k = 1, 2, …: Σ E·e^(−k h/Dp) = E·q/(1−q)
    cumulativeX: (E * q / (1 - q)) / Ec,
    inRange: CD >= CDmin - 1e-9 && CD <= CDmax + 1e-9, beyond4Dp: CD > 4 * Dp,
  }
}
