// Publication figure: a self-contained SVG with physical size (mm) and font size (pt).
// Units inside the SVG are points (1 pt = 1/72 in), so stroke widths and font sizes are real print sizes.

export type FigPoint = { x: number; y: number; sd: number; n: number; good: boolean; include: boolean }
export type FigData = {
  pts: FigPoint[]
  noFilm: number[] // ln E of exposures that gave no film
  fit: { Dp: number; b: number; lnEc: number; Ec: number; r2: number; lnEmin: number; lnEmax: number } | null
  xDom: [number, number]
  /** several series on one plot (comparison); replaces pts/fit when given */
  multi?: { name: string; color: string; pts: FigPoint[]; fit: FigData['fit'] }[]
}
export type Marker = 'circle' | 'square' | 'triangle' | 'diamond' | 'triangleDown' | 'circleOpen' | 'squareOpen' | 'triangleOpen'
export const MARKERS: Marker[] = ['circle', 'square', 'triangle', 'diamond', 'triangleDown', 'circleOpen', 'squareOpen', 'triangleOpen']
/** SVG for a marker centred at (cx, cy), size r */
export function markerSvg(m: Marker, cx: number, cy: number, r: number, col: string, lw: number) {
  const open = m.endsWith('Open'), base = m.replace('Open', '') as Marker
  const fill = open ? '#fff' : col, st = open ? `stroke="${col}" stroke-width="${lw.toFixed(2)}"` : ''
  const P = (pts: [number, number][]) => `<path d="M${pts.map(([x, y]) => `${(cx + x).toFixed(2)},${(cy + y).toFixed(2)}`).join('L')}Z" fill="${fill}" ${st}/>`
  if (base === 'square') { const q = r * 0.9; return P([[-q, -q], [q, -q], [q, q], [-q, q]]) }
  if (base === 'triangle') { const q = r * 1.25; return P([[0, -q], [q * 0.95, q * 0.7], [-q * 0.95, q * 0.7]]) }
  if (base === 'triangleDown') { const q = r * 1.25; return P([[0, q], [q * 0.95, -q * 0.7], [-q * 0.95, -q * 0.7]]) }
  if (base === 'diamond') { const q = r * 1.3; return P([[0, -q], [q, 0], [0, q], [-q, 0]]) }
  return `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}" ${st}/>`
}
export type Dest = 'journal1' | 'journal2' | 'thesis' | 'slide' | 'poster'
/** Where the figure is going sets width, height and type size together; `scale` enlarges or shrinks text and lines. */
export const DESTS: { id: Dest; label: string; widthMm: number; aspect: number; fontPt: number; hint: string }[] = [
  { id: 'journal1', label: 'Journal, single column', widthMm: 85, aspect: 0.8, fontPt: 8, hint: 'About 85 mm wide, 8–9 pt text, as most journals ask for' },
  { id: 'journal2', label: 'Journal, double column', widthMm: 170, aspect: 0.6, fontPt: 9, hint: 'Full page width, about 170 mm' },
  { id: 'thesis', label: 'Thesis / report', widthMm: 140, aspect: 0.72, fontPt: 10, hint: 'Text width of an A4 page, 10–11 pt text' },
  { id: 'slide', label: 'Slide', widthMm: 220, aspect: 0.62, fontPt: 16, hint: 'Large text and thick lines, readable from the back of the room' },
  { id: 'poster', label: 'Poster', widthMm: 250, aspect: 0.7, fontPt: 24, hint: 'Very large text for viewing from a distance' },
]
export type FigOpts = {
  dest: Dest; scale: number
  /** true = width, height and font size set by hand (Fine-tune) instead of from `dest` and `scale` */
  custom: boolean
  widthMm: number; aspect: number; fontPt: number; font: string
  colour: 'colour' | 'black'
  topAxis: boolean; range: boolean; ecLabel: boolean; excluded: boolean; noFilm: boolean
  residuals: boolean; annot: boolean; extrap: boolean; errorBars: boolean
  /** comparison only: extra panels of Dp and Ec against the number in the series names */
  trendDp?: boolean; trendEc?: boolean
}
export const DEFAULT_FIG: FigOpts = {
  dest: 'journal1', scale: 1, custom: false,
  widthMm: 85, aspect: 0.8, fontPt: 8, font: 'Arial', colour: 'black',
  topAxis: true, range: false, ecLabel: true, excluded: true, noFilm: true,
  residuals: false, annot: true, extrap: true, errorBars: true, trendDp: false, trendEc: false,
}

const PT_PER_MM = 72 / 25.4
/** Show the Ec intercept on the plot only if it lies within ~20× below the lowest exposure; a far-off intercept
 *  (a poor or shallow fit) would otherwise squash all the data into a corner. */
export const EC_REACH = Math.log(20)
export function xRangeWithEc(dataX: number[], lnEcs: number[]): [number, number] {
  if (!dataX.length) return [0, 1]
  let lo = Math.min(...dataX), hi = Math.max(...dataX)
  for (const e of lnEcs) if (Number.isFinite(e) && e >= lo - EC_REACH) lo = Math.min(lo, e)
  const pad = (hi - lo || 1) * 0.08
  return [Math.floor((lo - pad) * 2) / 2, Math.ceil((hi + pad) * 2) / 2]
}
/** E values (mJ/cm²) for a log axis between ln-values x0 and x1, thinned so labels never overlap.
 *  width: axis length; charW: width of one digit in the same units. */
export function eAxisValues(x0: number, x1: number, width: number, charW: number): number[] {
  const lo = Math.exp(x0), hi = Math.exp(x1)
  const p0 = Math.floor(Math.log10(lo)), p1 = Math.ceil(Math.log10(hi))
  const sets: { mults: number[]; every: number }[] = [{ mults: [1, 2, 5], every: 1 }, { mults: [1, 5], every: 1 }, { mults: [1], every: 1 }, { mults: [1], every: 2 }, { mults: [1], every: 3 }, { mults: [1], every: 5 }]
  // a narrow range (less than ~a factor 3) needs finer values, e.g. 20, 25, 30, 35
  const fine: { mults: number[]; every: number }[] = [{ mults: [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9], every: 1 }, { mults: [1, 2, 3, 4, 5, 6, 7, 8, 9], every: 1 }, { mults: [1, 1.5, 2, 3, 5, 7], every: 1 }]
  const ok = (st: { mults: number[]; every: number }) => {
    const vals: number[] = []
    for (let p = p0; p <= p1; p++) { if ((p - p0) % st.every) continue; for (const m of st.mults) { const v = +(m * 10 ** p).toPrecision(3); if (v >= lo && v <= hi) vals.push(v) } }
    const pos = vals.map(v => ((Math.log(v) - x0) / (x1 - x0)) * width), wid = vals.map(v => (eLabel(v).length + 1) * charW)
    return vals.length && pos.every((x, i) => i === 0 || x - pos[i - 1] >= (wid[i] + wid[i - 1]) / 2) ? vals : null
  }
  let best: number[] = []
  for (const st of sets) { const v = ok(st); if (v) { best = v; break } }
  if (best.length >= 3) return best
  for (const st of fine) { const v = ok(st); if (v && v.length > best.length) return v }
  return best
}
export const eLabel = (v: number) => (v >= 1 ? String(+v.toPrecision(3)) : String(+v.toPrecision(1)))
/** Axis titles are a step larger than tick labels */
export const TITLE_RATIO = 1.15

/** The size the figure will actually have (from the destination and the size slider, or set by hand). */
export function resolveFig(o: FigOpts): FigOpts {
  const base = { ...DEFAULT_FIG, ...o, noFilm: true } // no-film marks are always shown (the tick box was removed)
  if (base.custom) return base
  const d = DESTS.find(x => x.id === base.dest) ?? DESTS[0]
  const sc = Math.min(1.5, Math.max(0.7, base.scale || 1))
  return { ...base, widthMm: d.widthMm, aspect: d.aspect, fontPt: Math.round(d.fontPt * sc * 2) / 2 }
}
const fmt = (v: number) => {
  const a = Math.abs(v)
  return a >= 100 ? v.toFixed(0) : a >= 10 ? String(+v.toFixed(1)) : String(+v.toFixed(2))
}
function niceStep(range: number, target: number) {
  const raw = range / target, p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * p).find(v => v >= raw)!
}
function ticks(lo: number, hi: number, step: number) {
  const out: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10))
  return out
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** text with _x subscripts and ^x superscripts → SVG tspans (dy shifts work in browsers, Inkscape and Illustrator) */
const sizeOf = (extra: string, F: number) => { const m = extra.match(/font-size="([\d.]+)"/); return m ? Number(m[1]) : F }
/** Text with _x / ^x sub- and superscripts. Absolute sizes and shifts (not em or %), so PDF converters draw them too. */
function rich(s: string, fs: number) {
  let out = '', lvl = 0
  const parts = s.split(/([_^]\{[^}]*\}|[_^].)/)
  for (const p of parts) {
    if (!p) continue
    const m = p.match(/^([_^])\{?([^}]*)\}?$/)
    if (m && (p.startsWith('_') || p.startsWith('^'))) {
      const d = m[1] === '_' ? 0.2 : -0.36
      out += `<tspan dy="${((d - lvl) * fs).toFixed(3)}" font-size="${(fs * 0.7).toFixed(3)}">${esc(m[2])}</tspan>`
      lvl = d
    } else {
      out += `<tspan dy="${(-lvl * fs).toFixed(3)}" font-size="${fs.toFixed(3)}">${esc(p)}</tspan>`
      lvl = 0
    }
  }
  return out
}

export function renderFigure(d: FigData, o0: FigOpts): { svg: string; widthMm: number; heightMm: number; fontPt: number; titlePt: number; linePt: number } {
  const o = resolveFig(o0)
  const F = o.fontPt, TF = F * TITLE_RATIO
  const W = o.widthMm * PT_PER_MM
  const H = W * o.aspect
  const black = '#000', grey = '#6b6b6b'
  const cGood = o.colour === 'colour' ? '#0a8a4a' : black
  const cPoor = o.colour === 'colour' ? '#d1382c' : black
  const cFit = o.colour === 'colour' ? '#1f4fd1' : black
  const lw = Math.max(0.5, F / 12)  // axis line width
  const tick = F * 0.4

  const mL = TF * 1.25 + F * 3.0, mR = F * 1.2
  const mT = o.topAxis ? F * 1.55 + TF * 1.45 : F * 1.0
  const mB = F * 1.35 + TF * 1.7
  const gap = F * 0.9
  const plotW = W - mL - mR
  const totalPlotH = H - mT - mB
  const M = d.multi && d.multi.length ? d.multi : null
  const resH = o.residuals && d.fit && !M ? totalPlotH * 0.3 : 0
  const mainH = totalPlotH - (resH ? resH + gap : 0)

  const [x0, x1] = d.xDom
  const sx = (x: number) => mL + ((x - x0) / (x1 - x0)) * plotW
  // y: 0 → nice max
  const yTopData = M ? Math.max(1, ...M.flatMap(m => [...m.pts.filter(p => p.include || o.excluded).map(p => p.y + (o.errorBars && Number.isFinite(p.sd) ? p.sd : 0)),
      ...(m.fit ? [m.fit.Dp * (o.extrap ? x1 : m.fit.lnEmax) + m.fit.b] : [])])) : Math.max(1, ...d.pts.map(p => p.y + (o.errorBars && Number.isFinite(p.sd) ? p.sd : 0)),
    ...(d.fit && o.extrap ? [d.fit.Dp * x1 + d.fit.b] : d.fit ? [d.fit.Dp * d.fit.lnEmax + d.fit.b] : []))
  const yStep = niceStep(yTopData, 5)
  const yMax = Math.ceil((yTopData * 1.04) / yStep) * yStep
  const syM = (y: number) => mT + mainH - (y / yMax) * mainH
  const xStep = niceStep(x1 - x0, 6)
  const xt = ticks(x0, x1, xStep)

  const el: string[] = []
  const T = (x: number, y: number, s: string, anchor = 'middle', extra = '') =>
    `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" ${extra}>${rich(s, sizeOf(extra, F))}</text>`
  const clipMain = `<clipPath id="cm"><rect x="${mL}" y="${mT}" width="${plotW}" height="${mainH}"/></clipPath>`

  // fitted-range shading
  if (o.range && d.fit && !M) {
    const a = sx(Math.max(x0, d.fit.lnEmin)), b = sx(Math.min(x1, d.fit.lnEmax))
    el.push(`<rect x="${a.toFixed(2)}" y="${mT}" width="${(b - a).toFixed(2)}" height="${mainH.toFixed(2)}" fill="#ececec" stroke="none"/>`)
  }
  // fit line
  const g: string[] = []
  const r = F * 0.3
  const legend: { name: string; color: string; marker: Marker }[] = []
  // black-and-white comparison: series also differ by line style
  const DASH = ['', `${F * 0.6} ${F * 0.35}`, `${F * 0.12} ${F * 0.3}`, `${F * 0.8} ${F * 0.3} ${F * 0.12} ${F * 0.3}`, `${F * 1.2} ${F * 0.4}`]
  const dashOf = (k: number) => o.colour === 'colour' || !DASH[k % DASH.length] ? '' : ` stroke-dasharray="${DASH[k % DASH.length]}" stroke-linecap="round"`
  if (M) M.forEach((m, k) => {
    const col = o.colour === 'colour' ? m.color : '#000', mk = MARKERS[k % MARKERS.length]
    legend.push({ name: m.name, color: col, marker: mk })
    if (m.fit) {
      const f = m.fit, yv = (x: number) => f.Dp * x + f.b
      const a = Math.max(x0, f.lnEmin), b = Math.min(x1, f.lnEmax)
      g.push(`<line x1="${sx(a).toFixed(2)}" y1="${syM(yv(a)).toFixed(2)}" x2="${sx(b).toFixed(2)}" y2="${syM(yv(b)).toFixed(2)}" stroke="${col}" stroke-width="${(lw * 1.3).toFixed(2)}"${dashOf(k)}/>`)
      if (o.extrap) { const lo = Math.max(x0, f.lnEc); if (lo < a) g.push(`<line x1="${sx(lo).toFixed(2)}" y1="${syM(yv(lo)).toFixed(2)}" x2="${sx(a).toFixed(2)}" y2="${syM(yv(a)).toFixed(2)}" stroke="${col}" stroke-width="${lw.toFixed(2)}" stroke-dasharray="${(F * 0.45).toFixed(2)} ${(F * 0.3).toFixed(2)}"/>`) }
    }
    for (const p of m.pts) {
      if (!p.include && !o.excluded) continue
      const cx = sx(p.x), cy = syM(p.y)
      if (o.errorBars && Number.isFinite(p.sd) && p.sd > 0) {
        const t = syM(p.y + p.sd), bt = syM(Math.max(0, p.y - p.sd)), cap = r * 1.6
        g.push(`<path d="M${cx.toFixed(2)},${t.toFixed(2)}V${bt.toFixed(2)}M${(cx - cap).toFixed(2)},${t.toFixed(2)}H${(cx + cap).toFixed(2)}M${(cx - cap).toFixed(2)},${bt.toFixed(2)}H${(cx + cap).toFixed(2)}" stroke="${col}" stroke-width="${(lw * 0.85).toFixed(2)}" fill="none"/>`)
      }
      g.push(p.include ? markerSvg(mk, cx, cy, r, col, lw) : markerSvg((mk.endsWith('Open') ? mk : mk + 'Open') as Marker, cx, cy, r, grey, lw))
    }
    if (m.fit && o.ecLabel && m.fit.lnEc >= x0) el.push(`<circle cx="${sx(m.fit.lnEc).toFixed(2)}" cy="${syM(0).toFixed(2)}" r="${(r * 0.8).toFixed(2)}" fill="#fff" stroke="${col}" stroke-width="${lw.toFixed(2)}"/>`)
  })
  if (d.fit && !M) {
    const f = d.fit, yv = (x: number) => f.Dp * x + f.b
    const a = Math.max(x0, f.lnEmin), b = Math.min(x1, f.lnEmax)
    g.push(`<line x1="${sx(a).toFixed(2)}" y1="${syM(yv(a)).toFixed(2)}" x2="${sx(b).toFixed(2)}" y2="${syM(yv(b)).toFixed(2)}" stroke="${cFit}" stroke-width="${(lw * 1.5).toFixed(2)}"/>`)
    if (o.extrap) {
      const lo = Math.max(x0, f.lnEc)
      if (lo < a) g.push(`<line x1="${sx(lo).toFixed(2)}" y1="${syM(yv(lo)).toFixed(2)}" x2="${sx(a).toFixed(2)}" y2="${syM(yv(a)).toFixed(2)}" stroke="${cFit}" stroke-width="${lw.toFixed(2)}" stroke-dasharray="${(F * 0.45).toFixed(2)} ${(F * 0.3).toFixed(2)}"/>`)
      if (b < x1) g.push(`<line x1="${sx(b).toFixed(2)}" y1="${syM(yv(b)).toFixed(2)}" x2="${sx(x1).toFixed(2)}" y2="${syM(yv(x1)).toFixed(2)}" stroke="${cFit}" stroke-width="${lw.toFixed(2)}" stroke-dasharray="${(F * 0.45).toFixed(2)} ${(F * 0.3).toFixed(2)}"/>`)
    }
  }
  // points
  if (!M) for (const p of d.pts) {
    if (!p.include && !o.excluded) continue
    const cx = sx(p.x), cy = syM(p.y)
    const col = p.good ? cGood : cPoor
    if (o.errorBars && Number.isFinite(p.sd) && p.sd > 0) {
      const t = syM(p.y + p.sd), bt = syM(Math.max(0, p.y - p.sd)), cap = r * 1.8 // caps wider than the marker so short bars stay visible
      const ecol = p.include ? col : grey
      g.push(`<path d="M${cx.toFixed(2)},${t.toFixed(2)}V${bt.toFixed(2)}M${(cx - cap).toFixed(2)},${t.toFixed(2)}H${(cx + cap).toFixed(2)}M${(cx - cap).toFixed(2)},${bt.toFixed(2)}H${(cx + cap).toFixed(2)}" stroke="${ecol}" stroke-width="${lw.toFixed(2)}" fill="none"/>`)
    }
    if (!p.include) g.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="#fff" stroke="${grey}" stroke-width="${lw.toFixed(2)}"/>`)
    else if (p.good) g.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="${col}"/>`)
    else { const q = r * 1.3; g.push(`<path d="M${cx.toFixed(2)},${(cy - q).toFixed(2)}L${(cx + q).toFixed(2)},${cy.toFixed(2)}L${cx.toFixed(2)},${(cy + q).toFixed(2)}L${(cx - q).toFixed(2)},${cy.toFixed(2)}Z" fill="${col}"/>`) }
  }
  if (o.noFilm && !M) for (const x of d.noFilm) {
    if (x < x0 || x > x1) continue
    const cx = sx(x), cy = syM(0) - r * 1.4, q = r * 0.95
    g.push(`<path d="M${(cx - q).toFixed(2)},${(cy - q).toFixed(2)}L${(cx + q).toFixed(2)},${(cy + q).toFixed(2)}M${(cx + q).toFixed(2)},${(cy - q).toFixed(2)}L${(cx - q).toFixed(2)},${(cy + q).toFixed(2)}" stroke="${cPoor}" stroke-width="${(lw * 1.4).toFixed(2)}" stroke-linecap="round"/>`)
  }
  el.push(`<g clip-path="url(#cm)">${g.join('')}</g>`)
  // Ec marker (outside the clip so the circle is not cut by the axis); label to the left, away from the rising line
  if (d.fit && o.ecLabel && d.fit.lnEc >= x0 && !M) {
    const cx = sx(d.fit.lnEc), cy = syM(0)
    el.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(r * 1.05).toFixed(2)}" fill="#fff" stroke="${cFit}" stroke-width="${(lw * 1.3).toFixed(2)}"/>`)
    const label = o.annot ? 'E_c' : `E_c = ${fmt(d.fit.Ec)} mJ·cm^{−2}`
    const room = cx - mL, need = F * (o.annot ? 1.6 : 8)
    el.push(room > need
      ? T(cx - r * 1.6, cy - F * 0.55, label, 'end', `font-size="${(F * 0.9).toFixed(2)}"`)
      : T(cx, cy - F * 1.1, label, 'middle', `font-size="${(F * 0.9).toFixed(2)}"`))
  }

  // frame + y axis ticks/labels (main)
  el.push(`<rect x="${mL}" y="${mT}" width="${plotW.toFixed(2)}" height="${mainH.toFixed(2)}" fill="none" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
  for (const v of ticks(0, yMax, yStep)) {
    const y = syM(v)
    el.push(`<line x1="${mL}" y1="${y.toFixed(2)}" x2="${(mL + tick).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(`<line x1="${(mL + plotW).toFixed(2)}" y1="${y.toFixed(2)}" x2="${(mL + plotW - tick).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(T(mL - F * 0.35, y + F * 0.35, fmt(v), 'end'))
  }
  // x ticks on main bottom (labels only if no residual panel)
  const bottomMain = mT + mainH
  for (const v of xt) {
    const x = sx(v)
    el.push(`<line x1="${x.toFixed(2)}" y1="${bottomMain.toFixed(2)}" x2="${x.toFixed(2)}" y2="${(bottomMain - tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    if (!o.topAxis) el.push(`<line x1="${x.toFixed(2)}" y1="${mT}" x2="${x.toFixed(2)}" y2="${(mT + tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    if (!resH) el.push(T(x, bottomMain + F * 1.25, fmt(v)))
  }
  // top E axis
  if (o.topAxis) {
    for (const v of eAxisValues(x0, x1, plotW, F * 0.56)) {
      const x = sx(Math.log(v))
      el.push(`<line x1="${x.toFixed(2)}" y1="${mT}" x2="${x.toFixed(2)}" y2="${(mT + tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
      el.push(T(x, mT - F * 0.45, eLabel(v)))
    }
    el.push(T(mL + plotW / 2, mT - F * 1.5 - TF * 0.35, 'E (mJ·cm^{−2})', 'middle', `font-size="${TF.toFixed(2)}"`))
  }
  // y title (main)
  const yt = (cx: number, cy: number, s: string, size = TF) => `<text transform="translate(${cx.toFixed(2)},${cy.toFixed(2)}) rotate(-90)" text-anchor="middle" font-size="${size.toFixed(2)}">${rich(s, size)}</text>`
  el.push(yt(TF * 0.95, mT + mainH / 2, 'Curing Depth, C_D (µm)'))
  // annotation
  if (legend.length) {
    // legend: top-left inside the frame
    const lh = F * 1.3, x = mL + F * 0.7, y0 = mT + F * 0.9
    const wMax = Math.max(...legend.map(l => l.name.length)) * F * 0.55 + F * 2.6
    el.push(`<rect x="${(x - F * 0.35).toFixed(2)}" y="${(y0 - F * 0.55).toFixed(2)}" width="${wMax.toFixed(2)}" height="${(legend.length * lh + F * 0.3).toFixed(2)}" fill="#fff" fill-opacity="0.85" stroke="none"/>`)
    legend.forEach((l, i) => {
      const cy = y0 + i * lh + F * 0.15
      el.push(`<line x1="${(x - F * 0.2).toFixed(2)}" y1="${cy.toFixed(2)}" x2="${(x + F * 1.8).toFixed(2)}" y2="${cy.toFixed(2)}" stroke="${l.color}" stroke-width="${(lw * 1.3).toFixed(2)}"${dashOf(i)}/>`)
      el.push(markerSvg(l.marker, x + F * 0.8, cy, r, l.color, lw))
      el.push(T(x + F * 2.1, cy + F * 0.35, l.name, 'start'))
    })
  }
  if (o.annot && d.fit && !M) {
    const lines = [`D_p = ${d.fit.Dp.toFixed(1)} µm`, `E_c = ${fmt(d.fit.Ec)} mJ·cm^{−2}`, `R^2 = ${d.fit.r2.toFixed(4)}`]
    lines.forEach((s, i) => el.push(T(mL + F * 0.7, mT + F * (1.4 + i * 1.25), s, 'start')))
  }

  // residual panel
  let xAxisY = bottomMain
  if (resH && d.fit) {
    const top = bottomMain + gap, f = d.fit
    const res = d.pts.filter(p => p.include || o.excluded).map(p => ({ ...p, r: p.y - (f.Dp * p.x + f.b) }))
    const inc = res.filter(p => p.include)
    const rRaw = Math.max(1, ...inc.map(p => Math.abs(p.r) + (o.errorBars && Number.isFinite(p.sd) ? p.sd : 0))) * 1.15
    const rStep = niceStep(rRaw, 2), rMax = Math.ceil(rRaw / rStep) * rStep
    const syR = (v: number) => top + resH / 2 - (Math.max(-rMax, Math.min(rMax, v)) / rMax) * (resH / 2)
    el.push(`<clipPath id="cr"><rect x="${mL}" y="${top.toFixed(2)}" width="${plotW.toFixed(2)}" height="${resH.toFixed(2)}"/></clipPath>`)
    const rg: string[] = []
    rg.push(`<line x1="${mL}" y1="${syR(0).toFixed(2)}" x2="${(mL + plotW).toFixed(2)}" y2="${syR(0).toFixed(2)}" stroke="${cFit}" stroke-width="${lw.toFixed(2)}"/>`)
    for (const p of res) {
      const cx = sx(p.x), cy = syR(p.r)
      if (p.include && o.errorBars && Number.isFinite(p.sd) && p.sd > 0) {
        const t = syR(p.r + p.sd), bt = syR(p.r - p.sd), cap = r * 1.8
        rg.push(`<path d="M${cx.toFixed(2)},${t.toFixed(2)}V${bt.toFixed(2)}M${(cx - cap).toFixed(2)},${t.toFixed(2)}H${(cx + cap).toFixed(2)}M${(cx - cap).toFixed(2)},${bt.toFixed(2)}H${(cx + cap).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}" fill="none"/>`)
      }
      if (!p.include && Math.abs(p.r) > rMax) { // off scale: triangle pointing out of the panel
        const up = p.r > 0, e = up ? top + r * 1.6 : top + resH - r * 1.6, q = r * 1.1
        rg.push(`<path d="M${(cx - q).toFixed(2)},${(e + (up ? q : -q) * 0.6).toFixed(2)}L${cx.toFixed(2)},${(e + (up ? -q : q)).toFixed(2)}L${(cx + q).toFixed(2)},${(e + (up ? q : -q) * 0.6).toFixed(2)}Z" fill="#fff" stroke="${grey}" stroke-width="${lw.toFixed(2)}"/>`)
        continue
      }
      rg.push(p.include ? `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="${p.good ? cGood : cPoor}"/>`
        : `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="#fff" stroke="${grey}" stroke-width="${lw.toFixed(2)}"/>`)
    }
    el.push(`<g clip-path="url(#cr)">${rg.join('')}</g>`)
    el.push(`<rect x="${mL}" y="${top.toFixed(2)}" width="${plotW.toFixed(2)}" height="${resH.toFixed(2)}" fill="none" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    for (const v of [-rMax, 0, rMax]) {
      const y = syR(v)
      el.push(`<line x1="${mL}" y1="${y.toFixed(2)}" x2="${(mL + tick).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
      el.push(T(mL - F * 0.35, y + F * 0.35, fmt(v), 'end'))
    }
    for (const v of xt) {
      const x = sx(v)
      el.push(`<line x1="${x.toFixed(2)}" y1="${(top + resH).toFixed(2)}" x2="${x.toFixed(2)}" y2="${(top + resH - tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
      el.push(T(x, top + resH + F * 1.25, fmt(v)))
    }
    el.push(yt(TF * 0.95, top + resH / 2, 'Resid. (µm)', F))
    xAxisY = top + resH
  }
  el.push(T(mL + plotW / 2, xAxisY + F * 1.35 + TF * 1.15, 'ln E (mJ·cm^{−2})', 'middle', `font-size="${TF.toFixed(2)}"`))

  const wMm = o.widthMm, hMm = (H / PT_PER_MM)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm.toFixed(2)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" font-family="${esc(o.font)}, Helvetica, sans-serif" font-size="${F}" fill="#000">` +
    `<rect width="100%" height="100%" fill="#fff"/><defs>${clipMain}</defs>${el.join('')}</svg>`
  return { svg, widthMm: wMm, heightMm: hMm, fontPt: F, titlePt: +TF.toFixed(1), linePt: +lw.toFixed(2) }
}

/** Rasterise the SVG at a given dpi */
export async function figureToPng(svg: string, widthMm: number, dpi: number): Promise<Blob> {
  const px = Math.round((widthMm / 25.4) * dpi)
  const img = new Image()
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg')); img.src = url })
  const h = Math.round(px * (img.naturalHeight / img.naturalWidth || 0.78))
  const cv = document.createElement('canvas'); cv.width = px; cv.height = h
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px, h)
  ctx.drawImage(img, 0, 0, px, h)
  return await new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'))
}

/** PNG files carry their resolution in a pHYs chunk; set it so Word/LaTeX size the image correctly. */
export async function setPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  const ppm = Math.round(dpi / 0.0254)
  const chunk = new Uint8Array(21)
  const dv = new DataView(chunk.buffer)
  dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4)
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1
  dv.setUint32(17, crc32(chunk.subarray(4, 17)))
  // insert right after IHDR (8-byte signature + 25-byte IHDR chunk)
  const out = new Uint8Array(buf.length + 21)
  out.set(buf.subarray(0, 33), 0); out.set(chunk, 33); out.set(buf.subarray(33), 54)
  return new Blob([out], { type: 'image/png' })
}
function crc32(b: Uint8Array) {
  let c = ~0
  for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)) }
  return ~c >>> 0
}


export type TrendPt = { x: number; y: number; lo: number; hi: number; color: string; marker: Marker }
/** One small panel: a property (Dp or Ec) against the number in the series names. Returns SVG elements for a W×H box (pt). */
function trendPanel(pts: TrendPt[], W: number, H: number, o: FigOpts, yTitle: string, xTitle: string, label: string, clipId: string) {
  const F = o.fontPt, TF = F * TITLE_RATIO, lw = Math.max(0.5, F / 12), tick = F * 0.4, r = F * 0.3, black = '#000'
  const mL = TF * 1.25 + F * 2.6, mR = F * 0.9, mT = F * 1.6, mB = F * 1.35 + TF * 1.7
  const pw = W - mL - mR, ph = H - mT - mB
  const el: string[] = []
  const T = (x: number, y: number, s: string, anchor = 'middle', extra = '') => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" ${extra}>${rich(s, sizeOf(extra, F))}</text>`
  const sorted = [...pts].sort((a, b) => a.x - b.x)
  const xs = sorted.map(p => p.x)
  const xr = Math.max(...xs) - Math.min(...xs) || Math.abs(xs[0]) || 1
  const xStep = niceStep(xr * 1.2, 4)
  const x0 = Math.max(Math.min(...xs) >= 0 ? 0 : -Infinity, Math.floor((Math.min(...xs) - xr * 0.15) / xStep) * xStep), x1 = Math.ceil((Math.max(...xs) + xr * 0.15) / xStep) * xStep
  const yTop = Math.max(...sorted.flatMap(p => [p.hi, p.y]).filter(Number.isFinite), 1e-9)
  const yStep = niceStep(yTop, 4), yMax = Math.ceil((yTop * 1.08) / yStep) * yStep
  const sx = (x: number) => mL + ((x - x0) / (x1 - x0)) * pw, sy = (y: number) => mT + ph - (y / yMax) * ph
  const g: string[] = []
  // connecting line (guide for the eye)
  if (sorted.length > 1) g.push(`<polyline points="${sorted.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join(' ')}" fill="none" stroke="#777" stroke-width="${(lw * 0.9).toFixed(2)}" stroke-dasharray="${(F * 0.35).toFixed(2)} ${(F * 0.25).toFixed(2)}"/>`)
  for (const p of sorted) {
    const cx = sx(p.x), col = o.colour === 'colour' ? p.color : black
    if (o.errorBars && Number.isFinite(p.lo) && Number.isFinite(p.hi) && p.hi > p.lo) {
      const t = sy(p.hi), b = sy(Math.max(0, p.lo)), cap = r * 1.5
      g.push(`<path d="M${cx.toFixed(2)},${t.toFixed(2)}V${b.toFixed(2)}M${(cx - cap).toFixed(2)},${t.toFixed(2)}H${(cx + cap).toFixed(2)}M${(cx - cap).toFixed(2)},${b.toFixed(2)}H${(cx + cap).toFixed(2)}" stroke="${col}" stroke-width="${(lw * 0.85).toFixed(2)}" fill="none"/>`)
    }
    g.push(markerSvg(p.marker, cx, sy(p.y), r, col, lw))
  }
  el.push(`<clipPath id="${clipId}"><rect x="${mL}" y="${mT}" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}"/></clipPath><g clip-path="url(#${clipId})">${g.join('')}</g>`)
  el.push(`<rect x="${mL}" y="${mT}" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}" fill="none" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
  for (const v of ticks(0, yMax, yStep)) {
    const y = sy(v)
    el.push(`<line x1="${mL}" y1="${y.toFixed(2)}" x2="${(mL + tick).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(`<line x1="${(mL + pw).toFixed(2)}" y1="${y.toFixed(2)}" x2="${(mL + pw - tick).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(T(mL - F * 0.35, y + F * 0.35, fmt(v), 'end'))
  }
  for (const v of ticks(x0, x1, xStep)) {
    const x = sx(v)
    el.push(`<line x1="${x.toFixed(2)}" y1="${(mT + ph).toFixed(2)}" x2="${x.toFixed(2)}" y2="${(mT + ph - tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(`<line x1="${x.toFixed(2)}" y1="${mT}" x2="${x.toFixed(2)}" y2="${(mT + tick).toFixed(2)}" stroke="${black}" stroke-width="${lw.toFixed(2)}"/>`)
    el.push(T(x, mT + ph + F * 1.25, fmt(v)))
  }
  el.push(T(mL + pw / 2, mT + ph + F * 1.35 + TF * 1.15, xTitle, 'middle', `font-size="${TF.toFixed(2)}"`))
  el.push(`<text transform="translate(${(TF * 0.95).toFixed(2)},${(mT + ph / 2).toFixed(2)}) rotate(-90)" text-anchor="middle" font-size="${TF.toFixed(2)}">${rich(yTitle, TF)}</text>`)
  el.push(T(F * 0.2, F * 1.0, label, 'start', `font-weight="bold" font-size="${TF.toFixed(2)}"`))
  return el.join('')
}

/** The comparison figure, with optional Dp and Ec panels underneath, labelled (a), (b), (c). */
export function renderCompareFigure(d: FigData, o0: FigOpts, trend: { dp: TrendPt[]; ec: TrendPt[]; xTitle: string }) {
  const o = resolveFig(o0)
  const main = renderFigure(d, o)
  const panels = [...(o.trendDp && trend.dp.length >= 2 ? [{ pts: trend.dp, y: 'D_p (µm)' }] : []), ...(o.trendEc && trend.ec.length >= 2 ? [{ pts: trend.ec, y: 'E_c (mJ·cm^{−2})' }] : [])]
  if (!panels.length) return main
  const W = o.widthMm * PT_PER_MM, Hm = W * o.aspect, F = o.fontPt, TF = F * TITLE_RATIO
  const pw = panels.length === 2 ? W / 2 : W, ph = panels.length === 2 ? pw * 0.82 : W * 0.5
  const H = Hm + ph
  const inner = main.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
  const parts = [`<svg x="0" y="0" width="${W.toFixed(2)}" height="${Hm.toFixed(2)}" viewBox="0 0 ${W.toFixed(2)} ${Hm.toFixed(2)}">${inner}<text x="${(F * 0.2).toFixed(2)}" y="${(F * 1.0).toFixed(2)}" font-weight="bold" font-size="${TF.toFixed(2)}">(a)</text></svg>`]
  panels.forEach((p, i) => {
    const x = panels.length === 2 ? i * pw : 0
    parts.push(`<svg x="${x.toFixed(2)}" y="${Hm.toFixed(2)}" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}" viewBox="0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}">${trendPanel(p.pts, pw, ph, o, p.y, trend.xTitle, `(${'bc'[i]})`, `ct${i}`)}</svg>`)
  })
  const wMm = o.widthMm, hMm = H / PT_PER_MM
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm.toFixed(2)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" font-family="${esc(o.font)}, Helvetica, sans-serif" font-size="${F}" fill="#000"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`
  return { ...main, svg, heightMm: hMm }
}
