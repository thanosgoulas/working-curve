// Clipboard helpers: tab-separated text (pastes into Excel cells) + HTML table (pastes into Word / PowerPoint).
export type Grid = (string | number)[][]

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Copy format: 'excel' keeps descriptive lines; 'origin' gives one header line + plain columns. */
export const copyFmt = { target: 'excel' as 'excel' | 'origin', comma: false }
/** `origin`: a worksheet with Long Name, Units and Comments rows, used instead of `table` in the Origin layout */
export type Section = { meta?: Grid; table: Grid; notes?: Grid; origin?: Grid }

const cell = (c: string | number) => typeof c === 'number' ? (Number.isFinite(c) ? (copyFmt.comma ? String(c).replace('.', ',') : String(c)) : '') : c
export function gridToTsv(g: Grid) { return g.map(r => r.map(cell).join('\t')).join('\n') }
export function gridToHtml(g: Grid, headerRows = 1) {
  const rows = g.map((r, i) => {
    const tag = i < headerRows ? 'th' : 'td'
    return '<tr>' + r.map(c => `<${tag} style="border:1px solid #bbb;padding:2px 6px;${typeof c === 'number' ? 'text-align:right' : ''}">${esc(cell(c))}</${tag}>`).join('') + '</tr>'
  })
  return `<table style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt">${rows.join('')}</table>`
}

/** Flatten a section for the current target */
export function sectionGrid(sec: Section): { grid: Grid; headerRows: number } {
  if (copyFmt.target === 'origin') return sec.origin ? { grid: sec.origin, headerRows: 3 } : { grid: sec.table, headerRows: 1 }
  const meta = sec.meta ?? []
  return { grid: [...meta, ...sec.table, ...(sec.notes?.length ? [[], ...sec.notes] : [])], headerRows: meta.length + 1 }
}
export function copySection(sec: Section) { const { grid, headerRows } = sectionGrid(sec); return copyGrid(grid, headerRows) }

export async function copyGrid(g: Grid, headerRows = 1): Promise<boolean> {
  const tsv = gridToTsv(g)
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([tsv], { type: 'text/plain' }),
        'text/html': new Blob([gridToHtml(g, headerRows)], { type: 'text/html' }),
      })])
      return true
    }
  } catch { /* fall through to plain text */ }
  try { await navigator.clipboard.writeText(tsv); return true } catch { return false }
}

// ---------- pasting ----------
const num = (s: string) => {
  let t = s.trim().replace(/^"|"$/g, '')
  if (t === '') return null
  if (/^-?\d*,\d+$/.test(t)) t = t.replace(',', '.') // decimal comma (e.g. 74,5)
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}
function splitLine(l: string): string[] {
  if (l.includes('\t')) return l.split('\t')
  if (l.includes(';')) return l.split(';')
  if (l.includes(',')) return l.split(',')
  return l.trim().split(/\s+/)
}

const cv = (v: number[]) => {
  if (v.length < 2) return null
  const m = v.reduce((a, b) => a + b, 0) / v.length
  if (m === 0) return null
  return Math.abs(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) / m)
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : Infinity }

/** Replicates of one exposure time vary little. Rows layout: replicates run along a row (after the time column).
 *  Columns layout: replicates run down a column (below the time row). Pick the layout with the smaller spread. */
function guessLayout(rows: string[][]): 'rows' | 'cols' {
  if (rows.length < 2) return 'rows'
  const m = rows.map(r => r.map(num))
  const labelCol = m.every(r => r[0] === null) ? 1 : 0
  const rowCvs = m.map(r => cv(r.slice(1).filter((x): x is number => x !== null))).filter((x): x is number => x !== null)
  const width = Math.max(...m.map(r => r.length))
  const colCvs: number[] = []
  for (let j = labelCol; j < width; j++) {
    const v = m.slice(1).map(r => r[j]).filter((x): x is number => x != null)
    const c = cv(v); if (c !== null) colCvs.push(c)
  }
  return median(colCvs) < median(rowCvs) ? 'cols' : 'rows'
}

export type Parsed = { irradiance?: number; rows: { time: number; values: number[] }[]; skipped?: string[]; note?: string }

/** Worksheets often hold more than time + thicknesses, e.g. Origin:
 *  Time | Irradiance | Energy dose | ln E | CD1…CDn | mean | SD.
 *  Recognises the extra columns from the numbers themselves (headers optional) so they are not read as thicknesses.
 *  `m` = rows of cells (time first); returns the columns to keep as thicknesses and the irradiance if found. */
export type AutoRole = 'irradiance' | 'energy dose' | 'ln E' | 'mean' | 'SD'
export function detectColumns(m: (number | null)[][]): { keep: (j: number) => boolean; irradiance?: number; skipped: string[]; note?: string; roles: Record<number, AutoRole> } {
  const rows = m.filter(r => r[0] != null && (r[0] as number) > 0)
  const width = Math.max(0, ...rows.map(r => r.length))
  const all = { keep: (j: number) => j >= 1, skipped: [] as string[], roles: {} as Record<number, AutoRole> }
  if (!rows.length || width < 3) return all
  const col = (j: number) => rows.map(r => r[j] ?? null)
  const full = (v: (number | null)[]) => v.every(x => x != null) ? (v as number[]) : null
  const near = (a: number, b: number, rel = 0.003, abs = 0) => Math.abs(a - b) <= Math.max(rel * Math.abs(b), abs)
  const t = rows.map(r => r[0] as number)
  const drop = new Set<number>(); const skipped: string[] = []; const roles: Record<number, AutoRole> = {}
  let I: number | undefined, varies = false, j = 1
  let Irow: number[] | undefined, Erow: number[] | undefined
  for (; j < Math.min(width, 5); j++) {
    const v = full(col(j)); if (!v) break
    const ratio = v.map((x, i) => x / t[i])
    const constant = rows.length >= 2 && v[0] > 0 && v.every(x => near(x, v[0], 1e-6, 1e-9))
    const isE = !Erow && rows.length >= 2 && (Irow ? v.every((x, i) => near(x, t[i] * Irow![i])) : ratio.every(r => near(r, ratio[0])) && !near(ratio[0], 1, 1e-9))
    const lnRef = Erow ?? (Irow ? Irow.map((x, i) => x * t[i]) : undefined)
    const isLnE = !!lnRef && v.every((x, i) => near(x, Math.log(lnRef[i]), 0, 0.005))
    const nextE = full(col(j + 1)), perRowI = !Irow && !Erow && !!nextE && rows.length >= 2 && v.every((x, i) => x > 0 && near(nextE[i], x * t[i]))
    if (!Irow && !Erow && (constant && !isE || perRowI)) { Irow = v; if (constant) I = v[0]; else varies = true; drop.add(j); roles[j] = 'irradiance'; skipped.push('irradiance'); continue }
    if (isE) { Erow = v; if (I === undefined && !varies) I = ratio[0]; drop.add(j); roles[j] = 'energy dose'; skipped.push('energy dose'); continue }
    if (isLnE) { drop.add(j); roles[j] = 'ln E'; skipped.push('ln E'); continue }
    break
  }
  // trailing columns: mean, then SD (or SE) of the thicknesses
  const first = j
  const stats = (last: number) => rows.map(r => r.slice(first, last).filter((x): x is number => x != null && x > 0))
  const tol = (a: number, b: number) => near(a, b, 0.01, 0.06)
  const sdOf = (v: number[], pop = false) => { const mu = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / (v.length - (pop ? 0 : 1))) }
  const meanOf = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const isMean = (c: number, last: number) => { const vs = stats(last), cv = col(c); let k = 0; for (let i = 0; i < rows.length; i++) { if (vs[i].length < 2) continue; if (cv[i] == null || !tol(cv[i] as number, meanOf(vs[i]))) return false; k++ } return k > 0 }
  const isSpread = (c: number, last: number) => { const vs = stats(last), cv = col(c); let k = 0; for (let i = 0; i < rows.length; i++) { const v = vs[i]; if (v.length < 2) continue; const x = cv[i]; if (x == null) return false
      const s = sdOf(v), ok = [s, sdOf(v, true), s / Math.sqrt(v.length)].some(y => near(x, y, 0.02, 0.006)); if (!ok) return false; k++ } return k > 0 }
  if (width - first >= 4 && isMean(width - 2, width - 2) && isSpread(width - 1, width - 2)) { drop.add(width - 2); drop.add(width - 1); roles[width - 2] = 'mean'; roles[width - 1] = 'SD'; skipped.push('mean', 'SD') }
  else if (width - first >= 3 && isMean(width - 1, width - 1)) { drop.add(width - 1); roles[width - 1] = 'mean'; skipped.push('mean') }
  else if (width - first >= 4 && isSpread(width - 2, width - 2) && isMean(width - 1, width - 2)) { drop.add(width - 2); drop.add(width - 1); roles[width - 2] = 'SD'; roles[width - 1] = 'mean'; skipped.push('SD', 'mean') }
  const note = varies ? 'The irradiance differs between rows. This app uses one irradiance per test: enter it above, or split the rows into separate tests.' : undefined
  return { keep: (c: number) => c >= 1 && !drop.has(c), irradiance: varies ? undefined : I, skipped, note, roles }
}

/** layout 'rows': each line = time, thickness, thickness…   layout 'cols': first numeric line = times, below = thicknesses per column */
export function parseBlock(text: string, layout: 'rows' | 'cols' | 'auto' = 'auto'): Parsed {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim() !== '')
  let irradiance: number | undefined
  const body: string[][] = []
  for (const l of lines) {
    const cells = splitLine(l)
    if (/^\s*irradiance/i.test(cells[0] ?? '')) {
      const v = cells.slice(1).map(num).find(x => x !== null)
      if (v != null) irradiance = v
      continue
    }
    body.push(cells)
  }
  const numericRows = body.filter(c => c.some(x => num(x) !== null))
  // extra worksheet columns (irradiance, dose, ln E, mean, SD) mean the times run down the first column
  const det = detectColumns(body.filter(c => num(c[0] ?? '') !== null).map(c => c.map(num)))
  if (layout === 'auto') layout = det.skipped.length ? 'rows' : guessLayout(numericRows)
  const rows: Parsed['rows'] = []
  let skipped: string[] | undefined, note: string | undefined
  if (layout === 'rows') {
    skipped = det.skipped; note = det.note
    if (irradiance === undefined && det.irradiance !== undefined) irradiance = det.irradiance
    for (const c of body) {
      const t = num(c[0] ?? '')
      if (t === null) continue // header / label rows
      const values = c.map((x, j) => (det.keep(j) ? num(x) : null)).filter((v): v is number => v !== null)
      rows.push({ time: t, values })
    }
  } else {
    let hdr = -1
    for (let i = 0; i < body.length; i++) {
      const cells = body[i]
      const nonEmpty = cells.filter(x => x.trim() !== '')
      if (nonEmpty.length && nonEmpty.every(x => num(x) !== null)) { hdr = i; break }
      // allow a label in first cell, e.g. "Time (s)  2  4  6"
      if (nonEmpty.length > 1 && num(cells[0]) === null && cells.slice(1).filter(x => x.trim() !== '').every(x => num(x) !== null)) { hdr = i; break }
    }
    if (hdr >= 0) {
      const h = body[hdr]
      const offset = num(h[0]) === null ? 1 : 0
      const times = h.slice(offset).map(num)
      const cols: number[][] = times.map(() => [])
      for (const c of body.slice(hdr + 1)) {
        times.forEach((_, j) => { const v = num(c[j + offset] ?? ''); if (v !== null) cols[j].push(v) })
      }
      times.forEach((t, j) => { if (t !== null) rows.push({ time: t, values: cols[j] }) })
    }
  }
  return { irradiance, rows, skipped, note }
}

/** Turn a pasted single row/column (or list) of thicknesses into the typed format */
export function joinValues(text: string, comma = copyFmt.comma): number[] {
  const t = text.replace(/\r/g, '')
  // cell-separated (Excel/Origin): commas inside cells are decimal commas
  const parts = /[\n\t]/.test(t) ? t.split(/[\n\t;]+/) : comma ? t.split(/[;\s]+/) : t.split(/[,;\s]+/)
  return parts.map(num).filter((v): v is number => v !== null)
}

// ---------- column chooser ----------
// The user says what each column is; the app only makes the first guess.
export type Role = 'time' | 'thickness' | 'irradiance' | 'ignore'
export type Orientation = 'down' | 'across' // exposure times down the first column, or along the first row
export const ROLE_LABEL: Record<Role, string> = { time: 'Exposure time (s)', thickness: 'Thickness (µm)', irradiance: 'Irradiance (mW/cm²)', ignore: 'Ignore' }

/** Split pasted text (Excel, Origin, Word, a text file) into cells. */
export function textToCells(text: string): string[][] {
  const lines = text.replace(/^﻿/, '').replace(/\r/g, '').split('\n')
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return lines.filter(l => l.trim() !== '').map(l => splitLine(l).map(c => c.trim().replace(/^"(.*)"$/, '$1')))
}
export const cellNum = num
const transpose = (g: string[][]) => { const w = Math.max(0, ...g.map(r => r.length)); return Array.from({ length: w }, (_, j) => g.map(r => r[j] ?? '')) }

/** The block as columns: oriented so each exposure time is one row. Rows whose time cell isn't a number are label rows. */
export function orient(cells: string[][], o: Orientation): { grid: string[][]; width: number } {
  const g = o === 'down' ? cells : transpose(cells)
  return { grid: g, width: Math.max(0, ...g.map(r => r.length)) }
}
export const isDataRow = (r: string[], timeCol: number) => { const t = num(r[timeCol] ?? ''); return t !== null }

const NAME_HINTS: [RegExp, Role][] = [
  [/irradian|intensit|power density|mw\s*\/?\s*·?\s*cm/i, 'irradiance'],
  [/\b(time|exposure|t\s*\(s\)|sec)/i, 'time'],
  [/dose|energy|\bln\b|^ln|log|mean|average|avg|\bsd\b|sigma|std|stdev|error|\bse\b|\bcov\b|^n$|count|%|curing depth|fitted|residual/i, 'ignore'],
]

/** First guess at the orientation and the role of every column. */
export function guessRoles(cells: string[][]): { orientation: Orientation; roles: Role[] } {
  const numericRows = cells.filter(c => c.some(x => num(x) !== null))
  const down = detectColumns(cells.filter(c => num(c[0] ?? '') !== null).map(c => c.map(num)))
  // a "Time" label decides: at the top of a numeric column → times run down; at the start of a numeric row → across
  const isTimeLabel = (x: string) => /\b(time|exposure|zeit|temps|tiempo)\b|^t\s*\(s\)$|^t$/i.test(x)
  let byLabel: Orientation | null = null
  for (let i = 0; i < Math.min(cells.length, 6) && !byLabel; i++) for (let j = 0; j < (cells[i]?.length ?? 0) && !byLabel; j++) {
    if (!isTimeLabel(cells[i][j] ?? '')) continue
    const below = cells.slice(i + 1).filter(r => num(r[j] ?? '') !== null).length, right = cells[i].slice(j + 1).filter(x => num(x) !== null).length
    if (below >= 1 && below >= right) byLabel = 'down'; else if (right >= 1) byLabel = 'across'
  }
  const orientation: Orientation = byLabel ?? (down.skipped.length || guessLayout(numericRows) === 'rows' ? 'down' : 'across')
  const { grid, width } = orient(cells, orientation)
  // time column: the first column that is numeric in most rows
  const numericShare = (j: number) => grid.filter(r => num(r[j] ?? '') !== null).length
  let timeCol = 0
  for (let j = 0; j < width; j++) if (numericShare(j) >= Math.max(1, grid.length * 0.5)) { timeCol = j; break }
  const data = grid.filter(r => isDataRow(r, timeCol))
  const labels = grid.filter(r => !isDataRow(r, timeCol))
  const det = detectColumns(data.map(r => r.slice(timeCol).map(num)))
  const roles: Role[] = Array.from({ length: width }, (_, j) => {
    if (j < timeCol) return 'ignore'
    if (j === timeCol) return 'time'
    const auto = det.roles[j - timeCol]
    if (auto) return auto === 'irradiance' ? 'irradiance' : 'ignore'
    if (!data.some(r => num(r[j] ?? '') !== null)) return 'ignore'
    const name = labels.map(r => r[j] ?? '').join(' ').trim()
    // a label like "CD1" or "Cd 2" or "Thickness" stays a thickness; other recognised names decide the role
    if (name && !/\bc\s*_?\\?-?\(?d\)?\s*\d|thick|cure depth\s*\d|\bcd\b|µm|um\b/i.test(name)) {
      for (const [re, role] of NAME_HINTS) if (re.test(name)) return role === 'time' ? 'ignore' : role
    }
    return 'thickness'
  })
  return { orientation, roles }
}

export type Mapped = { irradiance?: number; rows: { time: number; values: number[] }[]; problems: string[]; warnings: string[]; summary: string }

/** Build the table from the user's choices, and check that it makes sense. */
export function applyRoles(cells: string[][], orientation: Orientation, roles: Role[]): Mapped {
  const { grid } = orient(cells, orientation)
  const problems: string[] = [], warnings: string[] = []
  const timeCols = roles.flatMap((r, j) => (r === 'time' ? [j] : []))
  const thick = roles.flatMap((r, j) => (r === 'thickness' ? [j] : []))
  const irrCols = roles.flatMap((r, j) => (r === 'irradiance' ? [j] : []))
  if (timeCols.length !== 1) problems.push(timeCols.length ? 'Choose only one exposure time column.' : 'Choose which column holds the exposure times.')
  if (!thick.length) problems.push('Choose at least one thickness column.')
  if (irrCols.length > 1) problems.push('Choose only one irradiance column.')
  const tc = timeCols[0] ?? 0
  // a label line such as "Irradiance  17.6" sets the irradiance too
  let irradiance: number | undefined
  for (const r of cells) if (/^\s*irradiance/i.test(r[0] ?? '')) { const v = r.slice(1).map(num).find(x => x !== null); if (v != null) irradiance = v }
  const rows: Mapped['rows'] = []
  let badTime = 0
  const data = grid.filter(r => isDataRow(r, tc))
  for (const r of data) {
    const t = num(r[tc] ?? '')!
    if (!(t > 0)) { badTime++; continue }
    rows.push({ time: t, values: thick.map(j => num(r[j] ?? '')).filter((v): v is number => v !== null) })
  }
  if (!problems.length && !rows.length) problems.push('No rows with a positive exposure time were found in the chosen time column.')
  if (badTime) warnings.push(`${badTime} row${badTime > 1 ? 's' : ''} with a zero or negative exposure time will be left out.`)
  if (irrCols.length === 1) {
    const v = data.map(r => num(r[irrCols[0]] ?? '')).filter((x): x is number => x !== null)
    if (!v.length) warnings.push('The irradiance column has no numbers.')
    else if (v.some(x => Math.abs(x - v[0]) > 1e-9 * Math.abs(v[0]))) warnings.push('The irradiance differs between rows. This app uses one irradiance per test, so it was not filled in: enter it yourself, or load the rows for each irradiance as a separate test.')
    else if (!(v[0] > 0)) warnings.push('The irradiance must be a positive number.')
    else irradiance = v[0]
  }
  if (rows.length && thick.length) {
    // sanity checks on the chosen thickness columns
    const vals = (j: number) => data.map(r => num(r[j] ?? ''))
    for (const j of thick) {
      const v = vals(j), others = thick.filter(k => k !== j)
      const t = data.map(r => num(r[tc] ?? ''))
      const isMeanOfOthers = others.length >= 2 && data.every((r, i) => { const o = others.map(k => num(r[k] ?? '')).filter((x): x is number => x !== null && x > 0); const x = v[i]; return x == null || o.length < 2 || Math.abs(x - o.reduce((a, b) => a + b, 0) / o.length) <= Math.max(0.01 * x, 0.06) }) && data.some((_, i) => v[i] != null)
      const ratio = data.map((_, i) => (v[i] != null && t[i] ? (v[i] as number) / (t[i] as number) : NaN)).filter(Number.isFinite)
      const looksLikeDose = ratio.length >= 2 && ratio.every(r => Math.abs(r - ratio[0]) <= 0.003 * Math.abs(ratio[0]))
      const col = `Column ${colName(j)}`
      if (isMeanOfOthers) warnings.push(`${col} looks like the mean of the other thickness columns — set it to Ignore?`)
      else if (looksLikeDose) warnings.push(`${col} rises in step with the exposure time, like an energy dose — set it to Ignore?`)
      else if (v.every(x => x == null || x < 30) && thick.length > 2 && data.length > 2 && v.some(x => x != null) && vals(thick.find(k => k !== j)!).some(x => x != null && x > 5 * Math.max(...v.filter((y): y is number => y != null))))
        warnings.push(`${col} has much smaller numbers than the other thickness columns (an SD or ln E?) — set it to Ignore?`)
    }
    const times = rows.map(r => r.time); if (new Set(times).size < times.length) warnings.push('Some exposure times appear more than once; each will be a separate row.')
  }
  const n = rows.map(r => r.values.length)
  const summary = rows.length ? `${rows.length} exposure time${rows.length > 1 ? 's' : ''}, ${Math.min(...n) === Math.max(...n) ? n[0] : `${Math.min(...n)}–${Math.max(...n)}`} thickness${Math.max(...n) === 1 ? '' : 'es'} each${irradiance !== undefined ? `, irradiance ${irradiance} mW/cm²` : ''}` : ''
  return { irradiance, rows, problems, warnings, summary }
}
export const colName = (j: number) => { let s = ''; j++; while (j > 0) { const m = (j - 1) % 26; s = String.fromCharCode(65 + m) + s; j = Math.floor((j - 1) / 26) } return s }

// ---------- chart image ----------
const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-size', 'font-family', 'font-weight', 'text-anchor', 'dominant-baseline']

export async function chartToPng(svg: SVGSVGElement, opts: { title: string; lines: string[]; legend: { color: string; label: string; shape: 'circle' | 'diamond' | 'line' | 'ring' | 'cross' }[] }): Promise<Blob> {
  const w = svg.clientWidth, h = svg.clientHeight
  const clone = svg.cloneNode(true) as SVGSVGElement
  const src = svg.querySelectorAll('*'), dst = clone.querySelectorAll('*')
  src.forEach((el, i) => {
    const cs = getComputedStyle(el)
    const d = dst[i] as SVGElement
    for (const p of PROPS) { const v = cs.getPropertyValue(p); if (v) d.style.setProperty(p, v) }
  })
  clone.setAttribute('width', String(w)); clone.setAttribute('height', String(h))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
  const img = new Image()
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg')); img.src = url })

  const S = 2, padTop = 44, padBottom = 34 + 18 * opts.lines.length, padX = 16
  const cv = document.createElement('canvas')
  cv.width = (w + padX * 2) * S; cv.height = (h + padTop + padBottom) * S
  const ctx = cv.getContext('2d')!
  ctx.scale(S, S)
  const bg = getComputedStyle(document.body).backgroundColor || '#fff'
  const fg = getComputedStyle(document.body).color || '#111'
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w + padX * 2, h + padTop + padBottom)
  ctx.fillStyle = fg; ctx.font = '600 16px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle'
  ctx.fillText(opts.title, padX, 22)
  ctx.drawImage(img, padX, padTop, w, h)
  // legend
  let x = padX + 4, y = padTop + h + 16
  ctx.font = '12px Inter, system-ui, sans-serif'
  for (const l of opts.legend) {
    ctx.fillStyle = l.color; ctx.strokeStyle = l.color; ctx.lineWidth = 2
    if (l.shape === 'circle') { ctx.beginPath(); ctx.arc(x + 5, y, 4.5, 0, 7); ctx.fill() }
    else if (l.shape === 'ring') { ctx.beginPath(); ctx.arc(x + 5, y, 4, 0, 7); ctx.stroke() }
    else if (l.shape === 'diamond') { ctx.beginPath(); ctx.moveTo(x + 5, y - 5.5); ctx.lineTo(x + 10.5, y); ctx.lineTo(x + 5, y + 5.5); ctx.lineTo(x - 0.5, y); ctx.fill() }
    else if (l.shape === 'cross') { ctx.beginPath(); ctx.moveTo(x + 1, y - 4); ctx.lineTo(x + 9, y + 4); ctx.moveTo(x + 9, y - 4); ctx.lineTo(x + 1, y + 4); ctx.stroke() }
    else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y); ctx.stroke() }
    ctx.fillStyle = fg
    const tx = x + (l.shape === 'line' ? 19 : 15)
    ctx.fillText(l.label, tx, y)
    x = tx + ctx.measureText(l.label).width + 16
  }
  ctx.fillStyle = fg; ctx.font = '13px Inter, system-ui, sans-serif'
  // "_x" renders x as a subscript
  opts.lines.forEach((t, i) => {
    let cx = padX + 4
    const cy = padTop + h + 40 + i * 18
    for (const [k, part] of t.split(/_(\w)/).entries()) {
      ctx.font = k % 2 ? '10px Inter, system-ui, sans-serif' : '13px Inter, system-ui, sans-serif'
      ctx.fillText(part, cx, k % 2 ? cy + 4 : cy)
      cx += ctx.measureText(part).width
    }
  })
  return await new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'))
}

export async function copyPng(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch { return false }
}
