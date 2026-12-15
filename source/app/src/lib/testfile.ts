// A Working Curve test saved as a plain .csv file that Excel also opens:
//   key,value lines (name, irradiance, test conditions, fit choices), a blank line,
//   then one row per exposure time: time, in fit (1/0), no film (1/0), thickness 1, thickness 2, …
// Numbers are always written with a decimal point and comma separators. When reading, files saved
// by Excel with semicolons and decimal commas, tabs, quotes and extra blank lines are all accepted.
import { detectColumns } from '../clip'

export type TestCond = { wavelength: string; source: string; direction: string; substrate: string; instrument: string; precision: string; notes: string }
export type TestRow = { time: string; values: number[]; include: boolean; noFilm: boolean }
/** One exposure series (one sample / resin). A test holds one or more, e.g. resins with increasing photoinitiator. */
export type TestSeries = { name: string; I: string; mode: 'means' | 'raw'; value: string; show: boolean; rows: TestRow[] }
export type TestData = {
  name: string; cond: TestCond
  /** include the test conditions in results, copies and the report */
  recCond?: boolean
  /** what changes between series, e.g. "Photoinitiator (wt%)" */
  varName: string
  lh: string; ratio: string; pI: string; series: TestSeries[]
}
export const newSeriesData = (name = 'Series 1'): TestSeries => ({ name, I: '', mode: 'means', value: '', show: true, rows: [] })

export const HEADER = 'Working Curve test'
const FIELDS: [keyof TestCond, string][] = [
  ['wavelength', 'Wavelength (nm)'], ['source', 'Light source'], ['direction', 'Cure direction'],
  ['substrate', 'Substrate / pattern'], ['instrument', 'Thickness instrument'], ['precision', 'Instrument precision (µm)'], ['notes', 'Notes'],
]

const q = (s: string) => /[",\n\r;]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s

export function toCsv(t: TestData, version = '1.0'): string {
  const lines: string[] = []
  lines.push(`${HEADER},v${version}`)
  lines.push(`Name,${q(t.name)}`)
  lines.push(`Record test conditions,${t.recCond ? 'Yes' : 'No'}`)
  for (const [k, label] of FIELDS) lines.push(`${label},${q(t.cond[k] ?? '')}`)
  lines.push(`Layer thickness (µm),${q(t.lh)}`)
  lines.push(`Cure depth / layer,${q(t.ratio)}`)
  lines.push(`Printing irradiance (mW/cm²),${q(t.pI)}`)
  lines.push(`Compared by,${q(t.varName)}`)
  for (const se of t.series) {
    lines.push('')
    lines.push(`Series,${q(se.name)}`)
    lines.push(`Irradiance (mW/cm²),${q(se.I)}`)
    lines.push(`Fit using,${se.mode === 'raw' ? 'All measurements' : 'Means'}`)
    lines.push(`Value,${q(se.value)}`)
    lines.push(`Show in comparison,${se.show ? 'Yes' : 'No'}`)
    const maxN = Math.max(1, ...se.rows.map(r => r.values.length))
    lines.push(['Exposure time (s)', 'In fit (1 = yes)', 'No film (1 = yes)', ...Array.from({ length: maxN }, (_, k) => `CD ${k + 1} (µm)`)].join(','))
    for (const r of se.rows) {
      if (r.time.trim() === '' && !r.values.length && !r.noFilm) continue
      lines.push([q(r.time), r.include ? 1 : 0, r.noFilm ? 1 : 0, ...r.values.map(String)].join(','))
    }
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n' // BOM so Excel reads µ and ² correctly
}

/** Split CSV text into rows of cells (handles quotes, CRLF, ; or tab delimiters). */
function parseCells(text: string): { rows: string[][]; delim: string } {
  const t = text.replace(/^﻿/, '')
  const sample = t.split(/\r?\n/).slice(0, 40).join('\n')
  const count = (c: string) => (sample.match(new RegExp(c === '\t' ? '\\t' : c, 'g')) || []).length
  const delim = count('\t') > count(',') && count('\t') >= count(';') ? '\t' : count(';') > count(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', inQ = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (inQ) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else inQ = false }
      else cell += c
    } else if (c === '"' && cell === '') inQ = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return { rows, delim }
}

const num = (s: string, commaDecimal: boolean): number | null => {
  let v = s.trim()
  if (v === '') return null
  if (commaDecimal || /^-?\d*,\d+$/.test(v)) v = v.replace(',', '.')
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export type ParseResult = { ok: true; data: TestData; warnings: string[] } | { ok: false; error: string }

/** Read a saved test (one or more series). Older single-series files and a plain table (time, thicknesses…) are accepted too. */
export function fromCsv(text: string, fileName = ''): ParseResult {
  if (!text || !text.trim()) return { ok: false, error: 'The file is empty.' }
  if (text.length > 20_000_000) return { ok: false, error: 'The file is too large to be a working-curve test.' }
  const { rows, delim } = parseCells(text)
  const commaDec = delim === ';'
  const warnings: string[] = []
  const data: TestData = {
    name: fileName.replace(/\.[^.]+$/, ''), lh: '50', ratio: '1.5', pI: '', varName: '',
    cond: { wavelength: '', source: '', direction: '', substrate: '', instrument: '', precision: '', notes: '' }, series: [],
  }
  const label = (r: string[]) => (r[0] ?? '').trim().toLowerCase()
  const blank = (r: string[]) => !r.some(c => c.trim() !== '')
  // settings seen before any "Series" line belong to the first series (older files)
  let cur: TestSeries | null = null
  const pending = newSeriesData()
  const target = () => cur ?? pending
  let dropped = 0
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], k = label(r), v = (r[1] ?? '').trim()
    if (blank(r) || k.startsWith(HEADER.toLowerCase())) continue
    if (k === 'series') { cur = { ...newSeriesData(v || `Series ${data.series.length + 1}`), I: data.series.length ? '' : pending.I, mode: data.series.length ? 'means' : pending.mode }; data.series.push(cur); continue }
    if (k.startsWith('exposure time') || num(r[0] ?? '', commaDec) !== null) {
      // a table: our own (In fit / No film columns) or a bare one (time + thicknesses)
      const own = k.startsWith('exposure time') && r.some(c => /in fit/i.test(c)) && r.some(c => /no film/i.test(c))
      const start = k.startsWith('exposure time') ? i + 1 : i
      let end = start
      while (end < rows.length && !blank(rows[end]) && num(rows[end][0] ?? '', commaDec) !== null) end++
      // also stop at the next labelled line (e.g. "Series") even without a blank line before it
      const tbl = rows.slice(start, end)
      const det = own ? null : detectColumns(tbl.map(x => x.map(c => num(c, commaDec))))
      if (det?.skipped.length) warnings.push(`Recognised and left out: ${det.skipped.join(', ')} column${det.skipped.length > 1 ? 's' : ''}.`)
      if (det?.note) warnings.push(det.note)
      if (!cur) { cur = { ...pending, name: pending.name }; data.series.push(cur) }
      if (det?.irradiance !== undefined && !cur.I) cur.I = String(+det.irradiance.toPrecision(10))
      for (const x of tbl) {
        const t = num(x[0] ?? '', commaDec)
        if (t === null || t <= 0) { dropped++; continue }
        const include = own ? (x[1] ?? '1').trim() !== '0' : true
        const noFilmCol = own ? (x[2] ?? '0').trim() === '1' : false
        const vals = (own ? x.slice(3) : x.filter((_, j) => det!.keep(j))).map(c => num(c, commaDec)).filter((y): y is number => y !== null && y >= 0)
        const allZero = vals.length > 0 && vals.every(y => y === 0)
        if (cur.rows.length < 500) cur.rows.push({ time: String(t), values: vals.filter(y => y !== 0), include, noFilm: noFilmCol || allZero })
      }
      i = end - 1
      continue
    }
    if (k === 'name') data.name = v || data.name
    else if (k.startsWith('irradiance')) target().I = v.replace(',', '.')
    else if (k.startsWith('fit using')) target().mode = /all/i.test(v) ? 'raw' : 'means'
    else if (k === 'value') target().value = v
    else if (k.startsWith('show in comparison')) target().show = !/^(no|0|false)/i.test(v)
    else if (k.startsWith('record test conditions')) data.recCond = /^(yes|1|true)/i.test(v)
    else if (k.startsWith('compared by')) data.varName = r.slice(1).join(delim).trim()
    else if (k.startsWith('layer thickness')) data.lh = v.replace(',', '.') || data.lh
    else if (k.startsWith('cure depth /')) data.ratio = v.replace(',', '.') || data.ratio
    else if (k.startsWith('printing irradiance')) data.pI = v.replace(',', '.')
    else {
      const f = FIELDS.find(([, l]) => l.toLowerCase() === k)
      if (f) data.cond[f[0]] = (r.slice(1).join(delim)).trim()
    }
  }
  if (data.recCond === undefined) data.recCond = Object.values(data.cond).some(v => v.trim() !== '') // older files: record if anything was filled in
  if (dropped) warnings.push(`${dropped} row${dropped > 1 ? 's' : ''} without a valid exposure time ${dropped > 1 ? 'were' : 'was'} skipped.`)
  data.series = data.series.filter(x => x.rows.length)
  if (!data.series.length) return { ok: false, error: 'No table of exposure times and thicknesses was found in this file.' }
  for (const x of data.series) if (x.I && !(Number(x.I) > 0)) { warnings.push(`The irradiance of ${x.name} is not a positive number; please enter it again.`); x.I = '' }
  return { ok: true, data, warnings }
}
