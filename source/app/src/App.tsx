import { useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import katex from 'katex'
import {
  ComposedChart, Scatter, Line, XAxis, YAxis, CartesianGrid,
  ErrorBar, ReferenceLine, ReferenceDot, ReferenceArea, Label as RLabel,
} from 'recharts'
import { Plus, Trash2, Copy, Copy as CopyIcon, ClipboardPaste, Info, Check, Image as ImageIcon, X, Undo2, Wand2, ListChecks, Download, FileSpreadsheet, FilePlus, FolderOpen, Save, SaveAll, FileText, ExternalLink, HelpCircle, ChevronLeft, ChevronRight, ArrowLeftRight, CalendarRange, Settings, AlertTriangle, ChevronDown, Layers, CopyPlus } from 'lucide-react'
import {
  Button, Input, Textarea, Label, Card, CardHeader, CardTitle, CardDescription, CardContent,
  Badge, Separator, Table, Modal, Check as Tick, Segmented, EditableText, TableHeader, TableBody, TableRow, TableHead, TableCell, TooltipProvider, Tip, cn,
} from './components/ui'
import { type Row, type FitMode, GOOD_N, groups, fit, findLinear, noFilmCheck, layerPlan, fitQuality, badTokens, covLevel, spacing, planTimes, parseNums, serializeVals, numFmt } from './calc'
import { ChartContainer, ChartTooltipCard, ChartLegendRow, type ChartConfig } from './components/chart'
import { renderFigure, renderCompareFigure, figureToPng, setPngDpi, DEFAULT_FIG, DESTS, resolveFig, MARKERS, xRangeWithEc, eAxisValues, eLabel, type FigOpts, type Dest } from './figure'
import { native, downloadBlob, pickFile, isTestFile, safeFilename, saveFailure, lastSavedPath } from './lib/files'
import { load, save, KEYS } from './lib/storage'
import { toCsv, fromCsv, HEADER, type TestData, type TestSeries } from './lib/testfile'
import { ColumnMapper } from './components/mapper'
import { CompareChart, TrendChart, MarkerShape, type CmpSeries } from './components/compare'
import { type Grid, type Section, copyFmt, copyGrid, copySection, joinValues, type Mapped, chartToPng, copyPng } from './clip'

type Cond = { wavelength: string; source: string; direction: string; substrate: string; instrument: string; precision: string; notes: string }
const EMPTY_COND: Cond = { wavelength: '', source: '', direction: '', substrate: '', instrument: '', precision: '', notes: '' }
type Saved = { I: string; rows: Row[]; mode?: FitMode; cond?: Cond; lh?: string; ratio?: string; pI?: string; name?: string }
type Settings = { target?: 'excel' | 'origin'; comma?: boolean; fig?: Partial<FigOpts>; theme?: 'light' | 'dark' | 'system'; textSize?: 'small' | 'normal' | 'large' | 'xlarge'; cb?: boolean }
export const APP_NAME = 'Working Curve', APP_VERSION = '1.0'
const blankRows = (): Row[] => Array.from({ length: 6 }, (_, k) => ({ id: k + 1, time: '', values: '', include: true }))
/** Example tests are files on the GitHub page, opened like any saved test */
export const EXAMPLES_URL = 'https://github.com/thanosgoulas/working-curve/tree/main/examples'
/** One exposure series in the app (rows are kept as typed) */
type Ser = { id: number; name: string; I: string; rows: Row[]; mode: FitMode; value: string; show: boolean }
let serId = 1
const newSer = (name: string, I = ''): Ser => ({ id: serId++, name, I, rows: blankRows(), mode: 'means', value: '', show: true })
/** Series colours (Okabe–Ito, colour-blind safe) and marker shapes, in fixed order */
export const SER_COLORS = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#7F7F7F', '#8C564B']
export const SER_MARKERS = ['circle', 'square', 'triangle', 'diamond', 'triangleDown', 'circleOpen', 'squareOpen', 'triangleOpen'] as const
const serColor = (k: number) => SER_COLORS[k % SER_COLORS.length]

function TeX({ tex, display }: { tex: string; display?: boolean }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: !!display, throwOnError: false }), [tex, display])
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

// f: numbers for people to read (decimal comma when chosen under Import & export › Format); fnum: always a point, for calculations and copies
let DEC_COMMA = false
const fnum = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–')
const f = (v: number, d = 2) => { const t = fnum(v, d); return DEC_COMMA ? t.replace('.', ',') : t }

type CopyState = 'idle' | 'ok' | 'fail'
function CopyButton({ label, onCopy, icon, variant = 'outline', tip, aria }: { label: string; onCopy: () => Promise<boolean>; icon?: React.ReactNode; variant?: 'outline' | 'default' | 'ghost'; tip?: string; aria?: string }) {
  const [st, setSt] = useState<CopyState>('idle')
  const b = <Button variant={variant} size="sm" aria-label={aria} onClick={async () => { const ok = await onCopy(); setSt(ok ? 'ok' : 'fail'); setTimeout(() => setSt('idle'), 1600) }}>
    {st === 'ok' ? <Check /> : st === 'fail' ? <X /> : (icon ?? <Copy />)}{st === 'ok' ? 'Copied' : st === 'fail' ? 'Copy blocked' : label}
  </Button>
  return tip ? <Tip content={tip}>{b}</Tip> : b
}


export default function App() {
  const init = useMemo(() => load<Settings>(KEYS.settings, {}), [])
  // ---- exposure series: the one being edited is `act`; I, rows and mode below always refer to it ----
  const [series, setSeries] = useState<Ser[]>(() => [newSer('Series 1')])
  const [act, setAct] = useState(0)
  const [varName, setVarName] = useState('')
  const cur = series[Math.min(act, series.length - 1)]
  const I = cur.I, rows = cur.rows, mode = cur.mode
  const updCur = (fn: (s: Ser) => Ser) => setSeries(ss => ss.map((x, k) => (k === Math.min(act, ss.length - 1) ? fn(x) : x)))
  const setI = (v: string) => updCur(x => ({ ...x, I: v }))
  const setRows = (u: Row[] | ((r: Row[]) => Row[])) => updCur(x => ({ ...x, rows: typeof u === 'function' ? u(x.rows) : u }))
  const setMode = (m: FitMode) => updCur(x => ({ ...x, mode: m }))
  const [testName, setTestName] = useState('')
  const [savedSnap, setSavedSnap] = useState<string>('')
  const [step, setStep] = useState<'data' | 'curve' | 'print' | 'figure' | 'help'>('data')
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(init.theme ?? 'system')
  const [textSize, setTextSize] = useState<'small' | 'normal' | 'large' | 'xlarge'>(init.textSize ?? 'normal')
  const [cb, setCb] = useState<boolean>(init.cb ?? false)
  type Dlg = { kind: 'name'; after?: () => void } | { kind: 'unsaved'; then: () => void } | { kind: 'message'; title: string; body: string } | { kind: 'confirm'; title: string; body: string; ok: string; then: () => void } | null
  const [dlg, setDlg] = useState<Dlg>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  // the "choose what each column is" window: pasted or opened data in any layout
  const [mapper, setMapper] = useState<{ text: string; source: string; at: number; name?: string } | null>(null)
  const [undo, setUndo] = useState<{ I: string; rows: Row[] } | null>(null)
  const [imgUrl, setImgUrl] = useState<string | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)
  type Hover = { chart: 'main' | 'res'; d: Record<string, any>; x: number; y: number } | null
  const [hover, setHover] = useState<Hover>(null)
  const mainBoxRef = useRef<HTMLDivElement>(null)
  const resBoxRef = useRef<HTMLDivElement>(null)
  const [pMin, setPMin] = useState('2')
  const [pMax, setPMax] = useState('16')
  const [pN, setPN] = useState('6')
  const [cond, setCond] = useState<Cond>({ ...EMPTY_COND })
  const [recCond, setRecCond] = useState(false)
  const [showRes, setShowRes] = useState(false)
  const [serMenu, setSerMenu] = useState(false)
  // Escape closes the topmost open window or menu, wherever the keyboard focus is
  const escRef = useRef<() => void>(() => {})
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') escRef.current() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const [curveView, setCurveView] = useState<'one' | 'compare'>('one')
  const [figWhat, setFigWhat] = useState<'one' | 'compare'>('one')
  // Windows app: the file this test was opened from or last saved to (plain Save writes there again)
  const [filePath, setFilePath] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [figZoom, setFigZoom] = useState<'fit' | 'print'>('fit')
  const [fineTune, setFineTune] = useState(false)
  const [io, setIo] = useState<null | 'copy' | 'format' | 'help'>(null) // Import & export pop-up and its tab
  const [planOpen, setPlanOpen] = useState(false)
  // the conditions that go into results, copies, captions and the report: only when the user chose to record them
  const oc: Cond = recCond ? cond : EMPTY_COND
  const [finderMsg, setFinderMsg] = useState<string | null>(null)
  const [lh, setLh] = useState<string>('50')
  const [ratio, setRatio] = useState<string>('1.5')
  const [pI, setPI] = useState<string>('')
  const [target, setTarget] = useState<'excel' | 'origin'>(init.target ?? 'excel')
  const [comma, setComma] = useState<boolean>(init.comma ?? false)
  DEC_COMMA = comma
  const [fig, setFig] = useState<FigOpts>({ ...DEFAULT_FIG, ...(init.fig ?? {}) })
  const setF = <K extends keyof FigOpts>(k: K, v: FigOpts[K]) => setFig(o => ({ ...o, [k]: v }))
  copyFmt.target = target; copyFmt.comma = comma; numFmt.comma = comma
  /** switch the typed number format, converting what is already in the table */
  function switchComma(next: boolean) {
    if (next === comma) return
    setRows(rs => rs.map(r => { const v = parseNums(r.values); return { ...r, values: serializeVals(v, next) } }))
    numFmt.comma = next; setComma(next)
  }
  const setC = (k: keyof Cond, v: string) => setCond(c => ({ ...c, [k]: v }))

  // settings are remembered (Windows app: %APPDATA%\WCURVE\settings.json); tests are saved as .csv files
  useEffect(() => { save(KEYS.settings, { target, comma, fig, theme, textSize, cb }) }, [target, comma, fig, theme, textSize, cb])
  useEffect(() => {
    const r = document.documentElement
    if (theme === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme)
    r.setAttribute('data-text', textSize)
    if (cb) r.setAttribute('data-cb', '1'); else r.removeAttribute('data-cb')
  }, [theme, textSize, cb])

  // ---- the current test, as saved in a .csv file ----
  const toTestSeries = (x: Ser): TestSeries => ({ name: x.name, I: x.I, mode: x.mode, value: x.value, show: x.show,
    rows: x.rows.map(r => ({ time: r.time, values: parseNums(r.values), include: r.include, noFilm: !!r.noFilm })) })
  const currentTest = (): TestData => ({ name: testName, cond, recCond, varName, lh, ratio, pI, series: series.map(toTestSeries) })
  const snapshot = () => toCsv({ ...currentTest(), name: '' })
  const blankSnap = useMemo(() => toCsv({ name: '', cond: { ...EMPTY_COND }, recCond: false, varName: '', lh: '50', ratio: '1.5', pI: '', series: [{ name: 'Series 1', I: '', mode: 'means', value: '', show: true, rows: [] }] }), [])
  const dirty = snapshot() !== (savedSnap || blankSnap)
  function applyTest(t: TestData) {
    setCond({ ...EMPTY_COND, ...t.cond }); setRecCond(!!t.recCond); setLh(t.lh || '50'); setRatio(t.ratio || '1.5'); setPI(t.pI || ''); setVarName(t.varName || '')
    const ss: Ser[] = (t.series.length ? t.series : [{ name: 'Series 1', I: '', mode: 'means' as FitMode, value: '', show: true, rows: [] }]).map(x => {
      const rr: Row[] = x.rows.map((r, k) => ({ id: k + 1, time: r.time, values: serializeVals(r.values), include: r.include, noFilm: r.noFilm || undefined }))
      while (rr.length < 3) rr.push({ id: rr.length + 1, time: '', values: '', include: true })
      return { id: serId++, name: x.name, I: x.I, rows: rr, mode: x.mode, value: x.value, show: x.show }
    })
    setSeries(ss); setAct(0); setTestName(t.name); setFilePath(''); setFinderMsg(null); setUndo(null); setHover(null)
  }
  /** run `then` now, or after asking about unsaved changes */
  function guard(then: () => void) { if (dirty) setDlg({ kind: 'unsaved', then }); else then() }
  function newTest() {
    guard(() => { applyTest({ name: '', cond: { ...EMPTY_COND }, recCond: false, varName: '', lh: '50', ratio: '1.5', pI: '', series: [] }); setSeries([newSer('Series 1')]); setSavedSnap(''); setStep('data') })
  }
  function openText(text: string, fileName: string) {
    if (!text.replace(/^\uFEFF/, '').trimStart().toLowerCase().startsWith(HEADER.toLowerCase())) {
      // someone else's table (Excel, Origin, instrument export): let the user say what each column is
      if (!text.trim()) { setDlg({ kind: 'message', title: `Couldn't open ${fileName || 'the file'}`, body: 'The file is empty.' }); return }
      setMapper({ text, source: fileName || 'file', at: 0, name: fileName.replace(/\.[^.]+$/, '') }); return
    }
    const r = fromCsv(text, fileName)
    if (!r.ok) { setDlg({ kind: 'message', title: `Couldn't open ${fileName || 'the file'}`, body: r.error }); return }
    applyTest(r.data)
    // remember what was opened, so "unsaved changes" only appears after an edit
    setTimeout(() => setSavedSnap('__pending__'), 0)
    setStep('data')
    const info = r.warnings.filter(w => w.startsWith('Recognised')), warn = r.warnings.filter(w => !w.startsWith('Recognised'))
    if (warn.length) setDlg({ kind: 'message', title: `Opened ${fileName}`, body: r.warnings.join(' ') })
    else showToast(`Opened ${fileName}${info.length ? ` · ${info[0].replace('Recognised and left out', 'left out')}` : ''}`)
  }
  async function openTest() {
    guard(async () => {
      try { const f = await pickFile(); if (f) { openText(f.text, f.name); if (f.path && f.text.replace(/^\uFEFF/, '').trimStart().toLowerCase().startsWith(HEADER.toLowerCase())) setFilePath(f.path) } }
      catch (e) { setDlg({ kind: 'message', title: "Couldn't open the file", body: String((e as Error)?.message ?? e) }) }
    })
  }
  function showToast(m: string) { setToast(m); setTimeout(() => setToast(t => (t === m ? null : t)), 2600) }
  async function saveTest() {
    // Windows app: Windows' own Save dialog asks for the name and the folder; plain Save then writes to the same file
    // Windows app: Windows' own Save dialog every time, starting at the file last opened or saved (keep the name to replace it, or change it)
    if (native) return writeTest(testName.trim())
    setNameDraft(testName || ''); setDlg({ kind: 'name' })
  }
  async function writeTest(name: string, overwrite?: string) {
    const t = { ...currentTest(), name }
    const r = await downloadBlob(new Blob([toCsv(t, APP_VERSION)], { type: 'text/csv' }), safeFilename(name || 'Untitled test') + '.csv', overwrite, filePath || undefined)
    if (r === 'saved') {
      let nm = name
      if (native && lastSavedPath) { setFilePath(lastSavedPath); if (!nm) nm = lastSavedPath.split(/[\\/]/).pop()!.replace(/\.csv$/i, '') }
      const t2 = { ...t, name: nm }
      if (nm !== name) { const r2 = native && lastSavedPath ? await downloadBlob(new Blob([toCsv(t2, APP_VERSION)], { type: 'text/csv' }), '', lastSavedPath) : 'saved'; void r2 }
      setTestName(nm); setSavedSnap(toCsv({ ...t2, name: '' }))
      showToast(native && lastSavedPath ? `Saved to ${lastSavedPath}` : `Saved ${safeFilename(nm)}.csv to your Downloads folder`); return true
    }
    if (r === 'failed') { const m = saveFailure('Copy the data with "Copy data" instead.'); setDlg({ kind: 'message', title: m.title, body: m.description }) }
    return false
  }
  // after opening a file or loading the example, the state that was just applied counts as saved
  useEffect(() => { if (savedSnap === '__pending__') setSavedSnap(snapshot()) })

  // keyboard shortcuts (also stop the built-in browser actions in the Windows app)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keyRef.current = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return
    const k = e.key.toLowerCase()
    if (['s', 'o', 'n', 'p'].includes(k)) {
      e.preventDefault()
      if (dlg) return
      if (k === 's') saveTest(); else if (k === 'o') openTest(); else if (k === 'n') newTest()
    }
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true)
  }, [])
  // drag a saved test (.csv) onto the window to open it
  const dropRef = useRef<(f: File) => void>(() => {})
  dropRef.current = (file: File) => { guard(async () => openText(await file.text(), file.name)) }
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault() }
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); if (isTestFile(f.name)) dropRef.current(f); else setDlg({ kind: 'message', title: "That file can't be opened", body: 'Drop a .csv, .txt or .tsv file here — a saved test, or a table from Excel or Origin. You can also copy cells and paste them into the table.' }) }
    window.addEventListener('dragover', over); window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop) }
  }, [])
  // Windows app: closing the window asks first when there are unsaved changes
  const closeRef = useRef<() => void>(() => {})
  closeRef.current = () => { guard(() => native?.confirmClose?.()) }
  useEffect(() => { native?.onMenu?.(cmd => { if (cmd === 'close-request') closeRef.current() }) }, [])
  // the file helper never started (Windows app only)
  const [nativeFailed, setNativeFailed] = useState(false)
  useEffect(() => { const h = () => setNativeFailed(true); window.addEventListener('wcurve-native-failed', h); return () => window.removeEventListener('wcurve-native-failed', h) }, [])

  const Inum = Number(I)
  const Ibad = !(Number.isFinite(Inum) && Inum > 0)
  const gs = useMemo(() => groups(rows, Inum), [rows, Inum, comma])
  const res = useMemo(() => fit(gs, mode), [gs, mode])
  // every series, for the comparison
  const allFits = useMemo(() => series.map((x, k) => { const g = groups(x.rows, Number(x.I)); return { k, ser: x, gs: g, res: fit(g, x.mode) } }), [series, comma])
  const multi = series.length > 1
  const shownFits = allFits.filter(a => a.ser.show)
  const cmpSeries: CmpSeries[] = shownFits.map(a => ({
    key: a.ser.id, name: a.ser.name, color: serColor(a.k), marker: MARKERS[a.k % MARKERS.length],
    pts: a.gs.filter(g => g.valid && Number.isFinite(g.mean)).map(g => ({ x: g.lnE, y: g.mean, sd: g.sd, include: g.include })),
    fit: a.res ? { Dp: a.res.Dp, b: a.res.b, lnEc: a.res.lnEc, lnEmin: Math.log(a.res.Emin), lnEmax: Math.log(a.res.Emax) } : null,
  }))
  // a series name such as "0.5 wt% PI": its first number is plotted, and the shared rest ("wt% PI") labels the axis
  const varNum = (v: string) => { const m = v.replace(/(\d),(\d)/g, '$1.$2').match(/[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/); return m ? Number(m[0]) : NaN }
  const varRest = (v: string) => v.replace(/(\d),(\d)/g, '$1.$2').replace(/[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/, '').trim()
  const autoAxis = (() => { const r = shownFits.map(a => varRest(a.ser.name)).filter(Boolean); return r.length && r.every(x => x === r[0]) ? r[0] : 'Series' })()
  // the panels' x-axis title: what the user typed, otherwise a guess from the series names
  const varAxis = varName.trim() || autoAxis
  const trendPts = (key: 'Dp' | 'Ec') => shownFits.filter(a => a.res && a.res.Dp > 0 && Number.isFinite(varNum(a.ser.name))).map(a => {
    const r = a.res!
    return key === 'Dp'
      ? { x: varNum(a.ser.name), y: r.Dp, lo: r.Dp - (Number.isFinite(r.seDp) ? r.seDp : 0), hi: r.Dp + (Number.isFinite(r.seDp) ? r.seDp : 0), color: serColor(a.k), marker: MARKERS[a.k % MARKERS.length], name: a.ser.name }
      : { x: varNum(a.ser.name), y: r.Ec, lo: Number.isFinite(r.EcLo) ? r.EcLo : r.Ec, hi: Number.isFinite(r.EcHi) ? r.EcHi : r.Ec, color: serColor(a.k), marker: MARKERS[a.k % MARKERS.length], name: a.ser.name }
  })
  // ---- series actions ----
  const uniqueName = (base: string) => { let n = base, k = 2; while (series.some(x => x.name === n)) n = `${base} ${k++}`; return n }
  function selectSeries(k: number) { setAct(k); setSerMenu(false); setFinderMsg(null); setUndo(null); setHover(null) }
  function addSeries(copy = false) {
    const x: Ser = copy ? { ...cur, id: serId++, name: uniqueName(`${cur.name} (copy)`), rows: cur.rows.map(r => ({ ...r })) } : { ...newSer(uniqueName(`Series ${series.length + 1}`), I), mode: cur.mode }
    setSeries(ss => [...ss, x]); setAct(series.length); setSerMenu(false); setFinderMsg(null); setUndo(null)
    if (step !== 'data') setStep('data')
    showToast(copy ? `Copied as ${x.name}` : `Added ${x.name} — enter its data`)
  }
  function deleteSeries() {
    if (!multi) return
    const k = Math.min(act, series.length - 1), name = cur.name
    setSerMenu(false)
    setDlg({ kind: 'confirm', title: `Delete ${name}?`, body: 'Its exposure times and thicknesses will be removed from this test.', ok: 'Delete', then: () => {
      setSeries(ss => ss.filter((_, j) => j !== k)); setAct(a => Math.max(0, a >= k ? a - 1 : a)); showToast(`Deleted ${name}`)
    } })
  }
  const setSer = (k: number, patch: Partial<Ser>) => setSeries(ss => ss.map((x, j) => (j === k ? { ...x, ...patch } : x)))

  const nextId = () => Math.max(0, ...rows.map(r => r.id)) + 1
  const upd = (id: number, p: Partial<Row>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...p } : r)))

  function runFinder() {
    const f0 = findLinear(gs, mode, 0.99)
    if (!f0) { setFinderMsg('No run of 3 or more consecutive exposure times reaches R² ≥ 0.99. Check the data or select points by hand.'); return }
    setUndo({ I, rows })
    const keep = new Set(f0.ids)
    setRows(rs => rs.map(r => ({ ...r, include: keep.has(r.id) })))
    const out = gs.filter(g => g.valid && !keep.has(g.id)).length
    setFinderMsg(`Linear region: ${f0.ids.length} consecutive exposure times with R² = ${f0.r2.toFixed(4)}.${out ? ` ${out} excluded (shown grey) — adjust with the Fit tick boxes if needed.` : ''}`)
  }
  function includeAll() { setUndo({ I, rows }); setRows(rs => rs.map(r => ({ ...r, include: true }))); setFinderMsg(null) }

  const condLines = (): string[] => {
    const parts = [
      oc.wavelength && `λ = ${oc.wavelength} nm`, oc.source && oc.source, oc.direction && oc.direction,
      oc.substrate && `substrate: ${oc.substrate}`,
      oc.instrument && `thickness: ${oc.instrument}${oc.precision ? ` (±${oc.precision} µm)` : ''}`,
    ].filter(Boolean) as string[]
    return parts
  }

  /** Load data the user mapped in the column chooser, starting at row index `at` (0 = replace the whole table). */
  function loadMapped(m: Mapped, at: number, name?: string, asNew = false) {
    if (asNew) {
      let id = 1
      const fresh: Row[] = m.rows.map(r => { const allZero = r.values.length > 0 && r.values.every(v => v === 0)
        return { id: id++, time: String(r.time), values: serializeVals(r.values.filter(v => v !== 0)), include: true, ...(allZero ? { noFilm: true } : {}) } })
      const x: Ser = { ...newSer(uniqueName(name || `Series ${series.length + 1}`), m.irradiance !== undefined ? String(+m.irradiance.toPrecision(10)) : I), rows: fresh }
      setSeries(ss => [...ss, x]); setAct(series.length); setStep('data'); setMapper(null)
      showToast(`Added ${x.name}: ${m.summary}`); return
    }
    setUndo({ I, rows })
    if (m.irradiance !== undefined) setI(String(+m.irradiance.toPrecision(10)))
    let id = Math.max(0, ...rows.map(r => r.id)) + 1
    const fresh: Row[] = m.rows.map(r => {
      const allZero = r.values.length > 0 && r.values.every(v => v === 0)
      return { id: id++, time: String(r.time), values: serializeVals(r.values.filter(v => v !== 0)), include: true, ...(allZero ? { noFilm: true } : {}) }
    })
    setRows(rs => at === 0 ? fresh : [...rs.slice(0, at), ...fresh, ...rs.slice(at + fresh.length)])
    if (name !== undefined && at === 0) setTestName(name)
    setStep('data'); setMapper(null)
    showToast(`Loaded ${m.summary}`)
  }

  // ---- copy sections (Excel layout = with descriptive lines; Origin layout = one header line + columns) ----
  const og = copyFmt.target === 'origin'
  const CD = (pre = '', post = '') => og ? `${pre}C\\-(D)${post}` : `${pre}CD${post}`
  const dataSec = (): Section => {
    const vals = rows.map(r => parseNums(r.values).filter(v => v !== 0))
    const maxN = Math.max(1, ...vals.map(v => v.length))
    const sig = (x: number) => Number.isFinite(x) ? +x.toPrecision(6) : ''
    const label = testName.trim()
    // Origin: the same worksheet layout as Thanos's own books — Long Name, Units and Comments rows, then the data
    const origin: Grid = [
      ['Time', 'Irradiance', 'Energy Dose', 'lnE', ...Array.from({ length: maxN }, (_, k) => `CD\\-(${k + 1})`), 'Curing Depth', 'Sigma'],
      ['s', 'mW·cm\\+(-2)', 'mJ·cm\\+(-2)', '', ...Array(maxN).fill('µm'), 'µm', 'µm'],
      Array(maxN + 6).fill(label),
      ...rows.map((r, i) => { const g = gs[i], t = Number(r.time), ok = t > 0 && Inum > 0
        return [ok ? t : '', ok ? Inum : '', ok ? sig(g.E) : '', ok ? sig(g.lnE) : '', ...Array.from({ length: maxN }, (_, k) => g.noFilm ? '' : vals[i][k] ?? ''),
          g.valid && Number.isFinite(g.mean) ? sig(g.mean) : '', g.valid && Number.isFinite(g.sd) ? sig(g.sd) : ''] }).filter(r => r[0] !== ''),
    ]
    return {
      origin,
      meta: [['Irradiance (mW/cm²)', Inum], ['0 = no film formed']],
      table: [
        ['Exposure time (s)', ...Array.from({ length: maxN }, (_, k) => CD('', ` ${k + 1} (µm)`))],
        ...rows.map((r, i) => [Number(r.time), ...(gs[i].noFilm ? [0] : vals[i])]),
      ],
    }
  }
  const summarySec = (): Section => ({
    table: [
      ['Exposure time (s)', 'E (mJ/cm²)', 'ln E', 'n', CD('Mean ', ' (µm)'), 'SD (µm)', 'CoV (%)', 'Replicates', 'In fit'],
      ...gs.filter(g => g.noFilm).map(g => [g.t, +fnum(g.E, 3), +fnum(g.lnE, 4), 0, og ? '' : 'No film', '', '', og ? 'No film' : '', 'No']),
      ...gs.filter(g => g.valid).map(g => [g.t, +fnum(g.E, 3), +fnum(g.lnE, 4), g.n, +fnum(g.mean, 2), Number.isFinite(g.sd) ? +fnum(g.sd, 2) : '', Number.isFinite(g.cov) ? +fnum(g.cov, 2) : '', g.good ? 'Good' : 'Not good', g.include ? 'Yes' : 'No']),
    ],
  })
  /** all series side by side */
  const cmpSec = (): Section => ({
    table: [
      ['Series', 'Irradiance (mW/cm²)', og ? 'D\\-(p) (µm)' : 'Dp (µm)', og ? 'SE of D\\-(p) (µm)' : 'SE of Dp (µm)', og ? 'E\\-(c) (mJ/cm²)' : 'Ec (mJ/cm²)', og ? 'E\\-(c) low' : 'Ec low (mJ/cm²)', og ? 'E\\-(c) high' : 'Ec high (mJ/cm²)', 'R²', 'Exposure times', 'Films', 'Fit using'],
      ...allFits.map(a => { const r = a.res
        return [a.ser.name, a.ser.I, r ? +fnum(r.Dp, 3) : '', r && Number.isFinite(r.seDp) ? +fnum(r.seDp, 3) : '', r ? +fnum(r.Ec, 4) : '', r && Number.isFinite(r.EcLo) ? +fnum(r.EcLo, 4) : '', r && Number.isFinite(r.EcHi) ? +fnum(r.EcHi, 4) : '',
          r ? +fnum(r.r2, 5) : '', r ? r.nGroups : '', r ? r.nFilms : '', a.ser.mode === 'raw' ? 'All measurements' : 'Means'] }),
    ],
  })
  const resultsSec = (): Section => res ? {
    table: [
      ['Quantity', 'Value', 'Unit'],
      ['Irradiance, I', Inum, 'mW/cm²'],
      ['Penetration depth, Dp', +fnum(res.Dp, 3), 'µm'],
      ['Dp standard error', Number.isFinite(res.seDp) ? +fnum(res.seDp, 3) : '', 'µm'],
      ['Critical energy, Ec', +fnum(res.Ec, 4), 'mJ/cm²'],
      ['Ec lower (−1 SE of ln Ec)', Number.isFinite(res.seLnEc) ? +fnum(res.EcLo, 3) : '', 'mJ/cm²'],
      ['Ec upper (+1 SE of ln Ec)', Number.isFinite(res.seLnEc) ? +fnum(res.EcHi, 3) : '', 'mJ/cm²'],
      ['ln Ec', +fnum(res.lnEc, 4), ''],
      ['Intercept', +fnum(res.b, 3), 'µm'],
      ['R²', +fnum(res.r2, 4), fitQuality(res.r2).label],
      ['Fit method', res.mode === 'raw' ? 'All individual measurements' : 'Mean per exposure time', ''],
      ['Exposure times in fit', res.nGroups, `of ${gs.filter(g => g.valid).length}`],
      ['Films in fit', res.nFilms, ''],
      ...(nfc ? [['No film formed up to', +nfc.maxE.toFixed(2), 'mJ/cm²'], ['Ec consistency', nfc.level === 'good' ? 'Consistent' : 'Ec below a no-film exposure', '']] as Grid : []),
      ['Fitted E min', +fnum(res.Emin, 2), 'mJ/cm²'], ['Fitted E max', +fnum(res.Emax, 2), 'mJ/cm²'],
      ['Fitted CD min', +fnum(res.CDmin, 2), 'µm'], ['Fitted CD max', +fnum(res.CDmax, 2), 'µm'],
      ['Deepest fitted CD / Dp', +(res.CDmax / res.Dp).toFixed(2), (res.CDmax / res.Dp) <= 4 ? 'within Jacobs limit (< 4)' : 'above Jacobs limit (< 4)'],
    ],
    notes: recCond ? [
      ['Test conditions', '', ''],
      ...([['Wavelength', oc.wavelength, 'nm'], ['Light source', oc.source, ''], ['Cure direction', oc.direction, ''],
        ['Substrate', oc.substrate, ''], ['Thickness instrument', oc.instrument, ''], ['Thickness precision', oc.precision, 'µm'], ['Notes', oc.notes, '']] as Grid).filter(r => String(r[1]).trim() !== ''),
    ] : [],
  } : { table: [['No fit yet']] }
  const plotSec = (): Section => {
    const pts0 = gs.filter(x => x.valid && Number.isFinite(x.mean))
    const fitX = res ? [Math.max(res.lnEc, Math.min(...pts0.map(p => p.lnE)) - 0.5), Math.max(...pts0.map(p => p.lnE))] : []
    const table: Grid = [['ln E', 'E (mJ/cm²)', CD('Mean ', ' (µm)'), 'SD (µm)', 'n', 'In fit (1 = yes)', CD('Fitted ', ' (µm)'), 'Residual (µm)', 'Fit line ln E', CD('Fit line ', ' (µm)')]]
    const nRows = Math.max(pts0.length, fitX.length)
    for (let k = 0; k < nRows; k++) {
      const p = pts0[k]
      const row: (string | number)[] = p ? [+fnum(p.lnE, 4), +fnum(p.E, 3), +fnum(p.mean, 2), Number.isFinite(p.sd) ? +fnum(p.sd, 2) : '', p.n, p.include ? 1 : 0, res ? +fnum(res.Dp * p.lnE + res.b, 2) : '', res ? +fnum(p.mean - (res.Dp * p.lnE + res.b), 2) : ''] : ['', '', '', '', '', '', '', '']
      if (res && k < fitX.length) row.push(+fnum(fitX[k], 4), +fnum(res.Dp * fitX[k] + res.b, 2)); else row.push('', '')
      table.push(row)
    }
    return { table, notes: res ? [['Fit line: CD = Dp·ln E + intercept'], ['Dp (µm)', +fnum(res.Dp, 3)], ['Intercept (µm)', +fnum(res.b, 3)], ['x-intercept ln Ec', +fnum(res.lnEc, 4)], ['R²', +fnum(res.r2, 4)]] : [] }
  }
  const templateSec = (): Section => {
    const times = plan.length ? plan : [2, 3, 4.5, 7, 10, 15]
    return {
      meta: [['Irradiance (mW/cm²)', ''], ['Enter one film thickness per cell; 0 = no film formed']],
      table: [['Exposure time (s)', ...Array.from({ length: GOOD_N + 1 }, (_, k) => CD('', ` ${k + 1} (µm)`))], ...times.map(t => [t, ...Array(GOOD_N + 1).fill('')])],
    }
  }
  const copyAll = () => {
    const parts = [resultsSec(), summarySec(), dataSec(), ...(plans.length ? [layerSec()] : [])].map(sec => [...(sec.meta ?? []), ...sec.table, ...(sec.notes ?? [])])
    return copyGrid(parts.flatMap((g, i) => i ? [[], ...g] : g))
  }

  async function copyChartImage(): Promise<boolean> {
    const svg = chartRef.current?.querySelector('svg.recharts-surface') as SVGSVGElement | null
    if (!svg) return false
    const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
    const blob = await chartToPng(svg, {
      title: 'Working curve',
      legend: [
        ...(goodPts.length ? [{ color: css('--good'), label: `Good (n ≥ ${GOOD_N})`, shape: 'circle' as const }] : []),
        ...(poorPts.length ? [{ color: css('--poor'), label: `Not good (n < ${GOOD_N})`, shape: 'diamond' as const }] : []),
        ...(exclPts.length ? [{ color: css('--muted-foreground'), label: 'Excluded from fit', shape: 'ring' as const }] : []),
        ...(nfPts.length ? [{ color: css('--poor'), label: 'No film formed', shape: 'cross' as const }] : []),
        { color: q ? css(`--${q.level}`) : css('--primary'), label: 'Linear fit', shape: 'line' },
      ],
      lines: res ? [
        'Error bars: ±1 SD',
        `D_p = ${f(res.Dp, 1)} µm    E_c = ${f(res.Ec, 2)} mJ·cm⁻²    R² = ${f(res.r2, 4)} (${fitQuality(res.r2).label})    I = ${I} mW·cm⁻²`,
        `Fitted range: E = ${f(res.Emin, 1)}–${f(res.Emax, 1)} mJ·cm⁻², ${res.nGroups} of ${gs.filter(g => g.valid).length} exposure times, ${res.mode === 'raw' ? 'all measurements' : 'means'}`,
        ...(condLines().length ? [condLines().join('    ')] : []),
      ] : [],
    }).catch(() => null)
    if (!blob) return false
    if (await copyPng(blob)) return true
    // fallback: show the picture so it can be right-clicked → Copy image
    setImgUrl(URL.createObjectURL(blob))
    return true
  }

  /** Paste handler for table cells */
  function onCellPaste(e: React.ClipboardEvent<HTMLInputElement>, rowIndex: number, cell: 'time' | 'values') {
    const t = e.clipboardData.getData('text/plain')
    const multiLine = /\n/.test(t.trim())
    const hasTab = t.includes('\t')
    if (cell === 'values' && !hasTab && multiLine) { // a single Excel column of thicknesses
      e.preventDefault(); upd(rows[rowIndex].id, { values: serializeVals(joinValues(t)) }); return
    }
    if (cell === 'values' && hasTab && !multiLine) { // a single Excel row of thicknesses
      e.preventDefault(); upd(rows[rowIndex].id, { values: serializeVals(joinValues(t)) }); return
    }
    if (hasTab || multiLine) { e.preventDefault(); setMapper({ text: t, source: 'pasted data', at: rowIndex }) }
  }

  // chart data
  const pts = gs.filter(g => g.valid && Number.isFinite(g.mean))
  const toPt = (g: typeof pts[number]) => ({ x: g.lnE, y: g.mean, err: Number.isFinite(g.sd) ? g.sd : 0, E: g.E, t: g.t, n: g.n, sd: g.sd })
  const goodPts = pts.filter(g => g.good && g.include).map(toPt)
  const poorPts = pts.filter(g => !g.good && g.include).map(toPt)
  const exclPts = pts.filter(g => !g.include).map(toPt)
  const nfPts = gs.filter(g => g.noFilm).map(g => ({ x: g.lnE, y: 0, E: g.E, t: g.t, nf: true }))
  const rawPts = mode === 'raw' ? pts.filter(g => g.include).flatMap(g => g.vals.map(v => ({ x: g.lnE, y: v }))) : []
  const resid0 = res ? pts.map(g => ({ x: g.lnE, r: g.mean - (res.Dp * g.lnE + res.b), inc: g.include, E: g.E, t: g.t, sd: Number.isFinite(g.sd) ? g.sd : 0 })) : []
  // scale to the fitted points (plus their SD) so their pattern is visible; excluded points beyond are pinned to the edge
  const rRaw = Math.max(1, ...resid0.filter(r => r.inc).map(r => Math.abs(r.r)), ...pts.filter(g => g.include && Number.isFinite(g.sd)).map(g => g.sd)) * 1.6
  const rStep = (() => { const m = rRaw / 2, p10 = 10 ** Math.floor(Math.log10(m)); return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(k => k * p10).find(v => v >= m)! })()
  const rMax = rStep * 2
  const resid = resid0.map(r => ({ ...r, y: Math.max(-rMax, Math.min(rMax, r.r)), off: Math.abs(r.r) > rMax }))
  const residIn = resid.filter(r => r.inc), residOut = resid.filter(r => !r.inc)
  let line: { x: number; y: number }[] = []
  let extLo: { x: number; y: number }[] = [], extHi: { x: number; y: number }[] = []
  let xDom: [number, number] = [0, 1]
  if (pts.length || nfPts.length) {
    xDom = xRangeWithEc([...pts.map(p => p.lnE), ...nfPts.map(p => p.x)], res && res.Dp > 0 ? [res.lnEc] : [])
    if (res) {
      const a = Number.isFinite(res.lnEc) ? Math.max(xDom[0], res.lnEc) : xDom[0]
      const y = (x: number) => res.Dp * x + res.b
      const x0 = Math.log(res.Emin), x1 = Math.log(res.Emax)
      line = [{ x: x0, y: y(x0) }, { x: x1, y: y(x1) }]
      if (a < x0) extLo = [{ x: a, y: y(a) }, { x: x0, y: y(x0) }]
      if (x1 < xDom[1]) extHi = [{ x: x1, y: y(x1) }, { x: xDom[1], y: y(xDom[1]) }]
    }
  }

  const yTopMain = Math.max(1, ...pts.map(g => g.mean + (Number.isFinite(g.sd) ? g.sd : 0)), ...(res && line.length ? [res.Dp * xDom[1] + res.b] : []))
  const yStepMain = (() => { const raw = yTopMain / 5, p10 = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(k => k * p10).find(v => v >= raw)! })()
  const yMaxMain = Math.ceil((yTopMain * 1.04) / yStepMain) * yStepMain
  const yTicksMain = Array.from({ length: Math.round(yMaxMain / yStepMain) + 1 }, (_, k) => +(k * yStepMain).toFixed(6))
  const lnTicks = Array.from({ length: Math.round((xDom[1] - xDom[0]) * 2) + 1 }, (_, k) => xDom[0] + k * 0.5)
  const eTicks = (() => {
    // thinned so labels never overlap (screen plot is roughly 700 px wide, 11 px digits ≈ 6.5 px)
    return eAxisValues(xDom[0], xDom[1], 640, 6.5).map(v => Math.log(v))
  })()
  const nPoor = gs.filter(g => g.valid && !g.good).length
  const q = res ? fitQuality(res.r2) : null
  const nfc = noFilmCheck(gs, res?.Ec)
  const printI = pI.trim() === '' ? Inum : Number(pI)
  const RATIOS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3]
  const plans = res && res.Dp > 0 ? RATIOS.map(r => layerPlan(Number(lh), r, res.Dp, res.Ec, printI, res.CDmin, res.CDmax)).filter(Boolean) as NonNullable<ReturnType<typeof layerPlan>>[] : []
  const chosen = res && res.Dp > 0 ? layerPlan(Number(lh), Number(ratio), res.Dp, res.Ec, printI, res.CDmin, res.CDmax) : null
  const layerSec = (): Section => ({
    meta: [[`Layer thickness ${lh} µm, Dp ${res ? f(res.Dp, 1) : ''} µm, Ec ${res ? f(res.Ec, 2) : ''} mJ/cm², printing irradiance ${printI} mW/cm²`]],
    table: [
      [CD('', ' / layer'), CD('', ' (µm)'), 'Overcure (µm)', 'E (mJ/cm²)', 'Exposure time (s)', 'Interface dose (× Ec)', 'Buried interface dose (× Ec)', 'Within fitted range (1 = yes)'],
      ...[...plans, ...(chosen && !RATIOS.includes(chosen.ratio) ? [chosen] : [])].sort((a, b) => a.ratio - b.ratio).map(p => [p.ratio, +fnum(p.CD, 1), +fnum(p.overcure, 1), +fnum(p.E, 2), +fnum(p.t, 2), +fnum(p.interfaceX, 2), +fnum(p.cumulativeX, 2), p.inRange ? 1 : 0]),
    ],
  })
  const chartConfig: ChartConfig = {
    good: { label: 'Mean', color: 'var(--primary)' },
    poor: { label: 'Not good', color: 'var(--poor)' },
    excluded: { label: 'Excluded', color: 'var(--muted-foreground)' },
    nofilm: { label: 'No film', color: 'var(--poor)' },
    films: { label: 'Films', color: 'var(--primary)' },
    fit: { label: 'Linear fit', color: 'var(--foreground)' },
  }
  const sp = useMemo(() => spacing(gs), [gs])
  const plan = useMemo(() => planTimes(Number(pMin), Number(pMax), Math.round(Number(pN))), [pMin, pMax, pN])

  // ---- publication figure ----
  const multiFigData = useMemo(() => {
    const M = allFits.filter(a => a.ser.show).map(a => ({ name: a.ser.name, color: serColor(a.k),
      pts: a.gs.filter(g => g.valid && Number.isFinite(g.mean)).map(g => ({ x: g.lnE, y: g.mean, sd: g.sd, n: g.n, good: g.good, include: g.include })),
      fit: a.res ? { Dp: a.res.Dp, b: a.res.b, lnEc: a.res.lnEc, Ec: a.res.Ec, r2: a.res.r2, lnEmin: Math.log(a.res.Emin), lnEmax: Math.log(a.res.Emax) } : null }))
    const xd = xRangeWithEc(M.flatMap(m => m.pts.map(p => p.x)), M.flatMap(m => (m.fit && m.fit.Dp > 0 ? [m.fit.lnEc] : [])))
    return { pts: [], noFilm: [], fit: null, xDom: xd, multi: M }
  }, [allFits])
  const figCompare = multi && figWhat === 'compare' && multiFigData.multi.length > 0
  const figure = useMemo(() => figCompare ? renderCompareFigure(multiFigData, fig, { dp: trendPts('Dp'), ec: trendPts('Ec'), xTitle: varAxis }) : renderFigure({
    pts: gs.filter(g => g.valid && Number.isFinite(g.mean)).map(g => ({ x: g.lnE, y: g.mean, sd: g.sd, n: g.n, good: g.good, include: g.include })),
    noFilm: gs.filter(g => g.noFilm).map(g => g.lnE),
    fit: res ? { Dp: res.Dp, b: res.b, lnEc: res.lnEc, Ec: res.Ec, r2: res.r2, lnEmin: Math.log(res.Emin), lnEmax: Math.log(res.Emax) } : null,
    xDom,
  }, fig), [gs, res, fig, xDom[0], xDom[1], figCompare, multiFigData, varAxis])
  const canDownload = true
  async function download(blob: Blob, name: string) {
    const r = await downloadBlob(blob, name)
    if (r === 'saved') showToast(`Saved ${name}`)
    else if (r === 'failed') { const m = saveFailure('Use the Copy buttons instead.'); setDlg({ kind: 'message', title: m.title, body: m.description }) }
  }
  const figName = `working-curve_${figure.widthMm}mm`
  async function copyFigPng(dpi = 600) {
    try { const b = await setPngDpi(await figureToPng(figure.svg, figure.widthMm, dpi), dpi); if (await copyPng(b)) return true; setImgUrl(URL.createObjectURL(b)); return true } catch { return false }
  }
  async function copyFigSvg() {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write && (ClipboardItem as unknown as { supports?: (t: string) => boolean }).supports?.('image/svg+xml')) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/svg+xml': new Blob([figure.svg], { type: 'image/svg+xml' }), 'text/plain': new Blob([figure.svg], { type: 'text/plain' }) })])
        return true
      }
      await navigator.clipboard.writeText(figure.svg); return true
    } catch { return false }
  }

  escRef.current = () => { if (dlg) setDlg(null); else if (mapper) setMapper(null); else setSerMenu(false) }
  function hasDataNow() { return Inum > 0 && gs.filter(g => g.valid).length >= 2 }

  /** wrap a marker with an invisible, larger hover target */
  const hov = (chart: 'main' | 'res', pp: { cx?: number; cy?: number; payload?: Record<string, any> }, node: React.ReactNode) => (
    <g onMouseEnter={() => setHover({ chart, d: pp.payload ?? {}, x: pp.cx ?? 0, y: pp.cy ?? 0 })} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }}>
      <circle cx={pp.cx} cy={pp.cy} r={12} fill="transparent" />
      {node}
    </g>
  )
  const mainTip = (d: Record<string, any>) => {
    const title = <>t = {d.t} s · E = {f(d.E, 1)} mJ·cm⁻²</>
    if (d.nf) return <ChartTooltipCard title={title} rows={[{ key: 'nf', label: 'No film formed', value: '', color: 'var(--poor)' }]} />
    return <ChartTooltipCard title={title} rows={[
      { key: 'cd', label: <>Mean C<sub>D</sub></>, value: `${f(d.y, 1)} µm`, color: d.inc === false ? 'var(--muted-foreground)' : d.n >= GOOD_N ? 'var(--good)' : 'var(--poor)' },
      { key: 'sd', label: 'SD', value: `± ${f(d.sd, 1)} µm`, indicator: 'none' },
      { key: 'n', label: 'Films (n)', value: d.n, indicator: 'none' },
      ...(res ? [{ key: 'fit', label: 'Fitted line', value: `${f(res.Dp * d.x + res.b, 1)} µm`, color: q ? `var(--${q.level})` : 'var(--primary)', indicator: 'line' as const }] : []),
    ]} footer={d.inc === false ? 'Excluded from fit' : undefined} />
  }
  const resTip = (d: Record<string, any>) => (
    <ChartTooltipCard title={<>t = {d.t} s · E = {f(d.E, 1)} mJ·cm⁻²</>} rows={[
      { key: 'r', label: 'Residual', value: `${d.r > 0 ? '+' : ''}${f(d.r, 1)} µm`, color: d.inc ? 'var(--primary)' : 'var(--muted-foreground)' },
      ...(d.inc ? [{ key: 'sd', label: 'SD', value: `± ${f(d.sd, 1)} µm`, indicator: 'none' as const }] : []),
    ]} footer={!d.inc ? `Excluded from fit${d.off ? ' · off scale' : ''}` : undefined} />
  )
  const tipBox = (chart: 'main' | 'res', box: React.RefObject<HTMLDivElement | null>) => {
    if (!hover || hover.chart !== chart) return null
    const w = box.current?.clientWidth ?? 800
    const flip = hover.x > w - 220
    return <div className="pointer-events-none absolute z-10 w-max" style={{ left: hover.x + (flip ? -14 : 14), top: hover.y, transform: `translate(${flip ? '-100%' : '0'}, -50%)` }}>{chart === 'main' ? mainTip(hover.d) : resTip(hover.d)}</div>
  }

  const seriesPicker = (
    <div className="relative">
      <Button variant="outline" size="sm" className="h-9 gap-2 pr-2" aria-haspopup="dialog" aria-expanded={serMenu} onClick={() => setSerMenu(o => !o)}>
        <Layers className="text-muted-foreground" />
        <span className="text-muted-foreground">Series</span>
        <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: serColor(act) }} />
        <span className="max-w-[16rem] truncate font-semibold">{cur.name}</span>
        {multi && <span className="text-xs text-muted-foreground">{act + 1} of {series.length}</span>}
        <ChevronDown className="text-muted-foreground" />
      </Button>
      {serMenu && <>
        <div className="fixed inset-0 z-30" onClick={() => setSerMenu(false)} />
        <div role="dialog" aria-label="Exposure series" className="absolute left-0 z-40 mt-1 w-[22rem] rounded-xl border bg-card p-2 shadow-lg" onKeyDown={e => { if (e.key === 'Escape') setSerMenu(false) }}>
          <div className="px-2 pt-1 pb-2 text-xs text-muted-foreground">{multi ? 'Click a series to work on it. Tick the ones to compare.' : 'Add more series to compare resins, e.g. with increasing photoinitiator or solid loading.'}</div>
          <div className="flex max-h-72 flex-col gap-0.5 overflow-auto">
            {series.map((x, k) => {
              const r = allFits[k]?.res
              return (
                <div key={x.id} className={cn('flex items-center gap-2 rounded-md px-2 py-1.5', k === act ? 'bg-muted' : 'hover:bg-muted/60')}>
                  {multi && <input type="checkbox" className="size-4 shrink-0 accent-[var(--primary)]" aria-label={`Compare ${x.name}`} checked={x.show} onChange={e => setSer(k, { show: e.target.checked })} />}
                  <svg viewBox="-8 -8 16 16" className="size-3.5 shrink-0"><MarkerShape m={MARKERS[k % MARKERS.length]} r={5.5} color={serColor(k)} stroke="none" /></svg>
                  <button type="button" className="min-w-0 flex-1 truncate text-left text-sm" onClick={() => selectSeries(k)}>{x.name}</button>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{r && r.Dp > 0 ? <>D<sub>p</sub> {f(r.Dp, 0)} · E<sub>c</sub> {f(r.Ec, 1)}</> : 'no fit yet'}</span>
                </div>
              )
            })}
          </div>
          <Separator className="my-2" />
          <div className="flex flex-col gap-0.5">
            <button type="button" onClick={() => addSeries(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium hover:bg-muted [&_svg]:size-4"><Plus />Add exposure series</button>
            <button type="button" onClick={() => addSeries(true)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground"><CopyPlus />Duplicate “{cur.name}”</button>
            {multi && <button type="button" onClick={deleteSeries} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-poor hover:bg-poor/10 [&_svg]:size-4"><Trash2 />Delete “{cur.name}”</button>}
          </div>
        </div>
      </>}
    </div>
  )
  const cTest = (
            <Card>
              <CardHeader>
                <CardTitle>Test conditions <span className="font-normal text-muted-foreground">(optional)</span></CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <Tick checked={recCond} onChange={setRecCond}>Record test conditions <span className="text-muted-foreground">(wavelength, light source, cure direction, substrate, instrument, notes)</span></Tick>
                  {recCond && <p className="mt-1 text-xs text-muted-foreground">These are added to the results, copies and figure caption. Empty fields are left out.</p>}
                </div>
                {recCond && <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="grid gap-1.5"><Label htmlFor="c-wl" className="text-xs">Wavelength (nm)</Label><Input id="c-wl" value={cond.wavelength} onChange={e => setC('wavelength', e.target.value)} placeholder="e.g. 405" className="h-8" /></div>
                    <div className="grid gap-1.5"><Label htmlFor="c-src" className="text-xs">Light source</Label><Input id="c-src" value={cond.source} onChange={e => setC('source', e.target.value)} placeholder="e.g. DLP printer, model" className="h-8" /></div>
                    <div className="grid gap-1.5"><Label className="text-xs">Cure direction</Label>
                      <Segmented label="Cure direction" value={cond.direction} onChange={v => setC('direction', cond.direction === v ? '' : v)} options={[{ value: 'Bottom-up', label: 'Bottom-up' }, { value: 'Top-down', label: 'Top-down' }]} className="h-8" />
                    </div>
                    <div className="grid gap-1.5"><Label htmlFor="c-sub" className="text-xs">Substrate / pattern</Label><Input id="c-sub" value={cond.substrate} onChange={e => setC('substrate', e.target.value)} placeholder="e.g. glass slide, 10 × 10 mm" className="h-8" /></div>
                    <div className="grid gap-1.5"><Label htmlFor="c-ins" className="text-xs">Thickness instrument</Label><Input id="c-ins" value={cond.instrument} onChange={e => setC('instrument', e.target.value)} placeholder="e.g. micrometer" className="h-8" /></div>
                    <div className="grid gap-1.5"><Label htmlFor="c-pre" className="text-xs">Instrument precision (± µm)</Label><Input id="c-pre" value={cond.precision} onChange={e => setC('precision', e.target.value)} placeholder="e.g. 1" className="h-8" /></div>
                  </div>
                  <div className="grid gap-1.5"><Label htmlFor="c-notes" className="text-xs">Notes (washing solvent and time, post-cure, environment…)</Label><Input id="c-notes" value={cond.notes} onChange={e => setC('notes', e.target.value)} className="h-8" /></div>
                </>}
              </CardContent>
            </Card>
  )
  const copyItem = (label: string, desc: React.ReactNode, onCopy: () => Promise<boolean>, icon?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3 border-b py-2.5 last:border-0">
      <div className="min-w-0"><div className="text-sm font-medium">{label}</div><div className="text-xs text-muted-foreground">{desc}</div></div>
      <CopyButton label="Copy" icon={icon} onCopy={onCopy} aria={`Copy ${label.toLowerCase()}`} />
    </div>
  )
  const ioModal = io && (
    <Modal labelId="io-title" size="lg" title="Import & export" onClose={() => setIo(null)}
      description="Move data between Working Curve and Excel, Origin or Word by copy and paste.">
      <div className="flex flex-col gap-4">
        <Segmented label="Section" value={io} onChange={setIo} options={[{ value: 'copy', label: 'Copy out' }, { value: 'format', label: 'Format' }, { value: 'help', label: 'How to' }]} className="max-w-sm" />
        {io === 'copy' && <div className="flex flex-col">
          <p className="mb-1 text-xs text-muted-foreground">Copied as a {target === 'origin' ? 'worksheet for Origin' : 'table for Excel / Word'}, numbers with a decimal {comma ? 'comma' : 'point'} — change this under Format. To bring data in, use <b className="text-foreground">Paste data</b> or paste straight into the table.</p>
          {copyItem('Data', target === 'origin' ? 'Time, irradiance, energy dose, lnE, every film thickness, mean and SD — with Long Name, Units and Comments rows' : 'Exposure time and every film thickness', () => copySection(dataSec()))}
          {copyItem('Summary', 'E, ln E, n, mean, SD, CoV and replicate rating for each exposure time', () => copySection(summarySec()))}
          {copyItem('Results', <>D<sub>p</sub>, E<sub>c</sub> with uncertainty, R², fitted range{recCond ? ' and test conditions' : ''}</>, () => copySection(resultsSec()))}
          {copyItem('Plot data', 'Points, error bars, fitted values, residuals and the fit line, to re-plot', () => copySection(plotSec()))}
          {step === 'curve' && copyItem('Graph image', 'Picture of the working-curve graph, for Word or PowerPoint (publication figure: step 4)', copyChartImage, <ImageIcon />)}
          {copyItem('Everything', 'Results, summary and data stacked in one block', copyAll)}
          {copyItem('Blank template', 'Headers and suggested exposure times to fill in, then paste back here', () => copySection(templateSec()), <FileSpreadsheet />)}
        </div>}
        {io === 'format' && <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <Label className="text-xs">Copied tables are laid out for</Label>
            <Segmented label="Copied tables are laid out for" value={target} onChange={setTarget} options={[{ value: 'excel', label: 'Excel / Word' }, { value: 'origin', label: 'Origin' }]} />
            <p className="text-xs text-muted-foreground">{target === 'origin' ? 'Plain number columns. Data comes as an Origin worksheet with Long Name, Units and Comments rows.' : 'Tables with descriptive lines (irradiance, notes, fit parameters).'}</p>
          </div>
          <div className="grid content-start gap-1.5">
            <Label className="text-xs">Decimal separator (typing and copying)</Label>
            <Segmented label="Decimal separator" value={comma ? 'comma' : 'point'} onChange={v => switchComma(v === 'comma')} options={[{ value: 'point', label: <>Point <span className="font-mono">74.5</span></> }, { value: 'comma', label: <>Comma <span className="font-mono">74,5</span></> }]} />
            <p className="text-xs text-muted-foreground">Pasting accepts both.{comma && ' Separate typed values with semicolons or spaces (74,5; 71,2).'}</p>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">These choices are remembered.</p>
        </div>}
        {io === 'help' && <div className="grid gap-5 text-sm sm:grid-cols-2 [&_li]:leading-relaxed">
                    <div>
                      <div className="mb-1 font-medium">Excel</div>
                      <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                        <li><b className="text-foreground">In:</b> select your block in any layout (with headers, units, extra columns such as mean or SD), Ctrl+C, then click any Time box here and Ctrl+V — or use <b className="text-foreground">Paste data</b>. A window shows the block: say what each column is (exposure time, thickness, irradiance or ignore) and whether the times run down a column or along a row. The app makes a first guess.</li>
                        <li><b className="text-foreground">Out:</b> any Copy button, then Ctrl+V in a cell. Tables paste as cells, numbers as numbers.</li>
                        <li>Start new measurements from <b className="text-foreground">Copy blank template</b> so the layout pastes straight back.</li>
                      </ol>
                    </div>
                    <div>
                      <div className="mb-1 font-medium">Origin</div>
                      <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                        <li><b className="text-foreground">Your data as an Origin worksheet:</b> choose <b className="text-foreground">Origin</b> above, then <b className="text-foreground">Copy data</b>. In Origin, click the <b className="text-foreground">Long Name</b> cell of column A and Ctrl+V. Columns: Time, Irradiance, Energy Dose, lnE, C<sub>D1</sub>…C<sub>Dn</sub>, Curing Depth (mean), Sigma (SD); units use Origin’s codes (<span className="font-mono">{"mJ·cm\\+(-2)"}</span>, <span className="font-mono">{"CD\\-(1)"}</span>) and the test name goes in Comments. Right-click Sigma › <i>Set As › Y Error</i>.</li>
                        <li><b className="text-foreground">Plot data:</b> <b className="text-foreground">Copy plot data</b>, click the first data cell of column A and Ctrl+V. A = ln E (X), C = mean C<sub>D</sub> (Y), D = SD (Y error); columns I–J hold the fit line.</li>
                        <li><b className="text-foreground">In from Origin:</b> select the worksheet (with or without the label rows), Ctrl+C, then click any Time box here and Ctrl+V, or use Paste data, and check the column choices. Irradiance, Energy Dose, lnE, mean and SD columns are usually recognised from the numbers. A .csv exported from Origin opens the same way.</li>
                      </ol>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="mb-1 font-medium">Figures for papers and slides</div>
                      <p className="text-muted-foreground">Use <b className="text-foreground">Publication figure</b> below the graph: set the column width and font, then Copy PNG (600 dpi) for Word or slides, or SVG for vector editing. You can also download .svg and .png files. <b className="text-foreground">Copy image</b> on the graph itself gives a quick screen-style picture with the results written underneath.</p>
                    </div>
                  </div>
                }
      </div>
    </Modal>
  )
  const cSeries = (
            <Card>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle className="flex items-center gap-2">{multi && <svg viewBox="-8 -8 16 16" className="size-3.5"><MarkerShape m={MARKERS[act % MARKERS.length]} r={5.5} color={serColor(act)} stroke="none" /></svg>}{multi ? <EditableText label="Series name" value={cur.name} onChange={v => updCur(x => ({ ...x, name: v || uniqueName(`Series ${act + 1}`) }))} inputClassName="h-8 text-base font-semibold" /> : 'Exposure series'}</CardTitle>
                  <CardDescription>Film thicknesses in µm, separated by commas.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setMapper({ text: '', source: 'pasted data', at: 0 })}><ClipboardPaste />Paste data</Button>
                  <Button variant="outline" size="sm" onClick={() => setIo('copy')}><ArrowLeftRight />Import &amp; export…</Button>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                  <div className="grid gap-1.5"><Label htmlFor="ser-name" className="text-xs">Series name</Label>
                    <Input id="ser-name" value={cur.name} onChange={e => updCur(x => ({ ...x, name: e.target.value }))} onBlur={e => { if (!e.target.value.trim()) updCur(x => ({ ...x, name: uniqueName(`Series ${act + 1}`) })) }} className="h-9" placeholder="e.g. 1.0 wt% PI" /></div>
                  <div className="grid gap-1.5"><Label htmlFor="irr" className="text-xs">Irradiance, I (mW/cm²)</Label>
                    <Input id="irr" type="number" min="0" step="any" value={I} aria-invalid={Ibad && I.trim() !== ''} onChange={e => setI(e.target.value)} onPaste={e => { const v = joinValues(e.clipboardData.getData('text/plain'))[0]; if (v !== undefined) { e.preventDefault(); setI(String(v)) } }} className="h-9" />
                    {Ibad && I.trim() !== '' && <p className="text-xs text-poor">Enter an irradiance greater than zero.</p>}</div>
                  
                </div>
                {undo && (
                  <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs text-muted-foreground">
                    <span>Table replaced.</span>
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setI(undo.I); setRows(undo.rows); setUndo(null) }}><Undo2 />Undo</Button>
                      <Button size="icon" variant="ghost" aria-label="Dismiss" onClick={() => setUndo(null)}><X /></Button>
                    </span>
                  </div>
                )}
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"><Tip content="Include this exposure time in the linear fit"><span>Fit</span></Tip></TableHead>
                      <TableHead className="w-16">Time t (s)</TableHead>
                      <TableHead className="min-w-48"><Tip content="Type 0 for a film that did not form; all 0 means no film formed at that exposure"><span>Thickness (µm)</span></Tip></TableHead>
                      <TableHead className="text-right">E (mJ/cm²)</TableHead>
                      <TableHead className="text-right">ln E</TableHead>
                      <TableHead className="text-right">n</TableHead>
                      <TableHead className="text-right">Mean C<sub>D</sub></TableHead>
                      <TableHead className="text-right">SD</TableHead>
                      <TableHead className="text-right"><Tip content="Coefficient of variation = SD / mean. ≤5% good, 5–10% acceptable, >10% check the films"><span>CoV (%)</span></Tip></TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => {
                      const g = gs[i]
                      const tBad = r.time !== '' && !(Number(r.time) > 0)
                      const vBad = badTokens(r.values)
                      return (
                        <TableRow key={r.id} className={cn(!r.include && !g.noFilm && 'opacity-50', g.noFilm && 'text-muted-foreground')}>
                          <TableCell>
                            <input type="checkbox" className="size-4 accent-[var(--primary)] cursor-pointer disabled:cursor-not-allowed" disabled={g.noFilm} checked={r.include && !g.noFilm} onChange={e => upd(r.id, { include: e.target.checked })} aria-label="Include in fit" />
                          </TableCell>
                          <TableCell><Input aria-label={`Exposure time, row ${i + 1} (s)`} type="number" min="0" step="any" value={r.time} aria-invalid={tBad} onChange={e => upd(r.id, { time: e.target.value })} onPaste={e => onCellPaste(e, i, 'time')} className="h-8 w-16 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" /></TableCell>
                          <TableCell>
                            <Input aria-label={`Film thicknesses, row ${i + 1} (µm)`} value={r.noFilm && !r.values ? '0' : r.values} aria-invalid={vBad} onChange={e => upd(r.id, { values: e.target.value, noFilm: undefined })} onPaste={e => onCellPaste(e, i, 'values')} className="h-8 font-mono text-xs" placeholder={comma ? "e.g. 74,5; 71,2; 76,0" : "e.g. 74, 71, 76, 72, 75"} />
                            {g.noFilm && <div className="mt-1 text-[11px] text-muted-foreground">No film formed — kept on record, left out of the fit.</div>}
                            {g.zeros > 0 && !g.noFilm && <div className="mt-1 text-[11px] text-warn">{g.zeros} film{g.zeros > 1 ? 's' : ''} entered as 0 left out — only {g.n} formed.</div>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{Number.isFinite(g.lnE) ? f(g.E, 1) : '–'}</TableCell>
                          <TableCell className="text-right tabular-nums">{Number.isFinite(g.lnE) ? f(g.lnE, 3) : '–'}</TableCell>
                          <TableCell className="text-right tabular-nums">{g.noFilm ? '–' : g.n > 0 ? (g.good ? g.n : <Tip content={`Fewer than ${GOOD_N} films — measure more`}><Badge variant="poor" className="tabular-nums">{g.n}</Badge></Tip>) : '–'}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(g.mean, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(g.sd, 1)}</TableCell>
                          <TableCell className={cn('text-right tabular-nums', covLevel(g.cov) === 'warn' && 'font-medium text-warn', covLevel(g.cov) === 'poor' && 'font-medium text-poor')}>{f(g.cov, 1)}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" aria-label="Remove row" onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))}><Trash2 /></Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button variant="outline" size="sm" onClick={() => setRows(rs => [...rs, { id: nextId(), time: '', values: '', include: true }])}><Plus />Add exposure time</Button>
                  <Button variant="ghost" size="sm" className="mr-auto" onClick={() => setPlanOpen(true)}><CalendarRange />Plan exposure times…</Button>
                  <p className="text-xs text-muted-foreground">Red n: fewer than {GOOD_N} films.</p>
                </div>
              </CardContent>
            </Card>
  )
  const cCurve = (
            <Card>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                <CardTitle>Working curve</CardTitle>
                <CardDescription>C<sub>D</sub> against ln E. Hover a point for its values.</CardDescription>
              </div>
                <div className="flex flex-wrap gap-2">
                  <Tip content="Selects the longest run of consecutive exposure times with R² ≥ 0.99 and excludes the rest (e.g. a plateau). You can still adjust the Fit tick boxes."><Button size="sm" onClick={runFinder}><Wand2 />Find linear region</Button></Tip>
                  <Button size="sm" variant="outline" onClick={includeAll}><ListChecks />Include all</Button>
                </div>
              </CardHeader>
              <CardContent>
                {finderMsg && (
                  <div className="mb-3 flex items-start justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2 text-xs">
                    <span>{finderMsg}</span>
                    <Button size="icon" variant="ghost" className="-my-1.5" aria-label="Dismiss" onClick={() => setFinderMsg(null)}><X /></Button>
                  </div>
                )}
                <div ref={chartRef}>
                 <div ref={mainBoxRef} className="relative">
                  <ChartContainer config={chartConfig} className="h-[340px] w-full sm:h-[400px]">
                    <ComposedChart margin={{ top: 8, right: 12, bottom: 30, left: 10 }}>
                      <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
                      {res && <ReferenceArea x1={Math.log(res.Emin)} x2={Math.log(res.Emax)} fill="var(--muted)" fillOpacity={0.7} stroke="none" ifOverflow="hidden"
                        />}
                      <XAxis xAxisId="E" orientation="top" type="number" dataKey="x" domain={xDom} ticks={eTicks} tickFormatter={(v: number) => eLabel(+Math.exp(v).toPrecision(3))} allowDataOverflow axisLine={false} tickLine={false} tickMargin={6} tick={{ fontSize: 11 }} height={22}
                        label={{ value: 'E (mJ·cm⁻²)', position: 'left', offset: 4, fill: 'var(--muted-foreground)', fontSize: 11 }} />
                      <XAxis type="number" dataKey="x" domain={xDom} ticks={lnTicks} allowDataOverflow axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 13 }}>
                        <RLabel value="ln E  (mJ·cm⁻²)" position="bottom" offset={14} fill="var(--foreground)" fontSize={16} fontWeight={500} />
                      </XAxis>
                      <YAxis type="number" dataKey="y" domain={[0, yMaxMain]} ticks={yTicksMain} allowDataOverflow axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 13 }} width={58}>
                        <RLabel content={(props: { viewBox?: unknown }) => {
                          const vb = (props.viewBox ?? {}) as { x?: number; y?: number; height?: number }
                          const cx = (vb.x ?? 0) + 6, cy = (vb.y ?? 0) + (vb.height ?? 0) / 2
                          return <text x={cx} y={cy} transform={`rotate(-90, ${cx}, ${cy})`} textAnchor="middle" dominantBaseline="middle" fill="var(--foreground)" fontSize={16} fontWeight={500}>
                            Curing Depth, C<tspan dy={4} fontSize={12}>D</tspan><tspan dy={-4}> (µm)</tspan>
                          </text>
                        }} />
                      </YAxis>
                      <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
                      {extLo.length > 0 && <Line data={extLo} dataKey="y" type="linear" stroke="var(--color-fit)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} legendType="none" />}
                      {extHi.length > 0 && <Line data={extHi} dataKey="y" type="linear" stroke="var(--color-fit)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} legendType="none" />}
                      {line.length > 0 && <Line data={line} dataKey="y" type="linear" stroke="var(--color-fit)" strokeWidth={2.5} dot={false} activeDot={false} isAnimationActive={false} legendType="none" />}
                      {rawPts.length > 0 && <Scatter name="Films" data={rawPts} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number }) => <circle cx={pp.cx} cy={pp.cy} r={2.5} fill="var(--color-films)" fillOpacity={0.45} />} />}
                      <Scatter name="Good" data={goodPts} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => hov('main', pp, <circle cx={pp.cx} cy={pp.cy} r={5.5} fill="var(--color-good)" stroke="var(--card)" strokeWidth={2} />)}>
                        <ErrorBar dataKey="err" direction="y" width={16} stroke="var(--color-good)" strokeWidth={1.75} />
                      </Scatter>
                      <Scatter name="Poor" data={poorPts} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => { const cx = pp.cx ?? 0, cy = pp.cy ?? 0; return hov('main', pp, <path d={`M${cx},${cy - 7} L${cx + 7},${cy} L${cx},${cy + 7} L${cx - 7},${cy} Z`} fill="var(--color-poor)" stroke="var(--card)" strokeWidth={2} />) }}>
                        <ErrorBar dataKey="err" direction="y" width={16} stroke="var(--color-poor)" strokeWidth={1.75} />
                      </Scatter>
                      <Scatter name="Excluded" data={exclPts.map(p => ({ ...p, inc: false }))} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => hov('main', pp, <circle cx={pp.cx} cy={pp.cy} r={5} fill="var(--card)" stroke="var(--color-excluded)" strokeWidth={1.75} />)}>
                        <ErrorBar dataKey="err" direction="y" width={16} stroke="var(--color-excluded)" strokeWidth={1.5} />
                      </Scatter>
                      {nfPts.length > 0 && <Scatter name="No film" data={nfPts} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => { const cx = pp.cx ?? 0, cy = pp.cy ?? 0; return hov('main', pp, <path d={`M${cx - 5},${cy - 5} L${cx + 5},${cy + 5} M${cx + 5},${cy - 5} L${cx - 5},${cy + 5}`} stroke="var(--color-nofilm)" strokeWidth={2.25} strokeLinecap="round" />) }} />}
                      {res && Number.isFinite(res.lnEc) && res.lnEc >= xDom[0] && <ReferenceDot x={res.lnEc} y={0} r={5.5} fill="var(--card)" stroke="var(--color-fit)" strokeWidth={2.25} ifOverflow="visible"
                        label={(lp: { viewBox?: { cx?: number; cy?: number; x?: number; y?: number } }) => {
                          const vb = lp.viewBox ?? {}; const x = (vb.cx ?? vb.x ?? 0), y = (vb.cy ?? vb.y ?? 0) - 14
                          return <text x={x} y={y} textAnchor="middle" fontSize={12} fontWeight={500} fill="var(--foreground)">E<tspan dy={3} fontSize={9}>c</tspan><tspan dy={-3}> = {f(res.Ec, res.Ec < 10 ? 2 : 1)}</tspan></text>
                        }} />}
                    </ComposedChart>
                  </ChartContainer>
                  {tipBox('main', mainBoxRef)}
                 </div>
                </div>
                <ChartLegendRow items={[
                  { key: 'good', label: <>Mean ± 1 SD</>, swatch: <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="var(--primary)" /></svg> },
                  ...(poorPts.length ? [{ key: 'poor', label: <>Fewer than {GOOD_N} films</>, swatch: <svg viewBox="0 0 12 12"><path d="M6 0.5 L11.5 6 L6 11.5 L0.5 6 Z" fill="var(--poor)" /></svg> }] : []),
                  ...(exclPts.length ? [{ key: 'ex', label: 'Left out of the fit', swatch: <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" /></svg> }] : []),
                  ...(nfPts.length ? [{ key: 'nf', label: 'No film', swatch: <svg viewBox="0 0 12 12"><path d="M2 2 L10 10 M10 2 L2 10" stroke="var(--poor)" strokeWidth="2" strokeLinecap="round" /></svg> }] : []),
                  ...(mode === 'raw' ? [{ key: 'films', label: 'Individual films', swatch: <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="3" fill="var(--primary)" fillOpacity="0.5" /></svg> }] : []),
                  { key: 'fit', label: <>Fit (dashed = extrapolated, grey band = fitted range)</>, swatch: <svg viewBox="0 0 16 12" className="!w-4"><line x1="0" y1="6" x2="16" y2="6" stroke="var(--foreground)" strokeWidth="2.5" /></svg> },
                ]} />
                {res && resid.length > 0 && <div className="mt-3 flex justify-end"><Tick checked={showRes} onChange={setShowRes}>Show residuals</Tick></div>}
                {res && resid.length > 0 && showRes && (
                  <div className="mt-3 border-t pt-4">
                    <div className="mb-2 flex flex-col gap-0.5">
                      <div className="text-sm font-medium">Residuals (mean C<sub>D</sub> − fitted line)</div>
                      <div className="text-xs text-muted-foreground">Random scatter around zero means the data are linear; a curve means they bend away from the Jacobs line.</div>
                    </div>
                    <div ref={resBoxRef} className="relative">
                    <ChartContainer config={chartConfig} className="h-44 w-full">
                      <ComposedChart margin={{ top: 8, right: 12, bottom: 4, left: 10 }}>
                        <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
                        {res && <ReferenceArea x1={Math.log(res.Emin)} x2={Math.log(res.Emax)} fill="var(--muted)" fillOpacity={0.7} stroke="none" ifOverflow="hidden" />}
                        <XAxis type="number" dataKey="x" domain={xDom} ticks={lnTicks} allowDataOverflow axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 12 }} />
                        <YAxis type="number" dataKey="y" domain={[-rMax, rMax]} ticks={[-rMax, -rStep, 0, rStep, rMax]} tickFormatter={(v: number) => String(+v.toFixed(1))} axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 12 }} width={58}>
                          <RLabel value="µm" angle={-90} position="insideLeft" style={{ textAnchor: 'middle' }} fill="var(--muted-foreground)" fontSize={12} />
                        </YAxis>
                        <ReferenceLine y={0} stroke="var(--color-fit)" strokeWidth={2} />
                        <Scatter data={residIn} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => hov('res', pp, <circle cx={pp.cx} cy={pp.cy} r={5} fill="var(--color-films)" stroke="var(--card)" strokeWidth={2} />)}>
                          <ErrorBar dataKey="sd" direction="y" width={14} stroke="var(--color-films)" strokeOpacity={0.7} strokeWidth={1.5} />
                        </Scatter>
                        <Scatter data={residOut} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: Record<string, any> }) => {
                          const cx = pp.cx ?? 0, cy = pp.cy ?? 0
                          if (pp.payload?.off) { const up = (pp.payload.y ?? 0) > 0; return hov('res', pp, <path d={up ? `M${cx - 5},${cy + 3} L${cx},${cy - 5} L${cx + 5},${cy + 3} Z` : `M${cx - 5},${cy - 3} L${cx},${cy + 5} L${cx + 5},${cy - 3} Z`} fill="var(--card)" stroke="var(--color-excluded)" strokeWidth={1.75} strokeLinejoin="round" />) }
                          return hov('res', pp, <circle cx={cx} cy={cy} r={4.5} fill="var(--card)" stroke="var(--color-excluded)" strokeWidth={1.75} />)
                        }} />
                      </ComposedChart>
                    </ChartContainer>
                    {tipBox('res', resBoxRef)}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
  )
  const rf = resolveFig(fig)
  const nRangeTxt = res ? (() => { const inc = gs.filter(g => g.valid && g.include); const lo = Math.min(...inc.map(g => g.n)), hi = Math.max(...inc.map(g => g.n)); return `, n = ${lo === hi ? lo : `${lo}–${hi}`} films per exposure` })() : ''
  const SHOW: [keyof FigOpts, React.ReactNode][] = [
    ['errorBars', 'Error bars (±1 SD)'], ['annot', <>D<sub>p</sub>, E<sub>c</sub> and R² on the plot</>], ['ecLabel', <>E<sub>c</sub> marker on the axis</>],
    ['topAxis', 'E axis along the top'], ['extrap', 'Dashed line beyond the fitted range'], ['excluded', 'Points left out of the fit'],
    ['range', 'Shade the fitted range'], ['residuals', 'Residual panel underneath'],
  ]
  const cmpTable = (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Series</TableHead>
          <TableHead className="text-right">I (mW/cm²)</TableHead>
          <TableHead className="text-right">D<sub>p</sub> (µm)</TableHead>
          <TableHead className="text-right">E<sub>c</sub> (mJ/cm²)</TableHead>
          <TableHead className="text-right">R²</TableHead>
          <TableHead className="text-right">Times / films</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {allFits.map(a => {
          const r = a.res, qq = r ? fitQuality(r.r2) : null
          return (
            <TableRow key={a.ser.id} className={cn(!a.ser.show && 'opacity-50')}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Compare ${a.ser.name}`} checked={a.ser.show} onChange={e => setSer(a.k, { show: e.target.checked })} />
                  <svg viewBox="-8 -8 16 16" className="size-3.5 shrink-0"><MarkerShape m={MARKERS[a.k % MARKERS.length]} r={5.5} color={serColor(a.k)} stroke="none" /></svg>
                  <button type="button" className="truncate text-left font-medium hover:underline" onClick={() => { selectSeries(a.k); setCurveView('one') }}>{a.ser.name}</button>
                </div>
              </TableCell>
              
              <TableCell className="text-right tabular-nums">{a.ser.I || '–'}</TableCell>
              <TableCell className="text-right tabular-nums">{r && r.Dp > 0 ? <>{f(r.Dp, 1)}{Number.isFinite(r.seDp) && <span className="text-muted-foreground"> ± {f(r.seDp, 1)}</span>}</> : '–'}</TableCell>
              <TableCell className="text-right tabular-nums">{r && r.Dp > 0 ? <>{f(r.Ec, 2)}{Number.isFinite(r.seLnEc) && <span className="text-muted-foreground"> ({f(r.EcLo, 2)}–{f(r.EcHi, 2)})</span>}</> : '–'}</TableCell>
              <TableCell className="text-right tabular-nums">{r && qq ? <span className={cn(qq.level === 'warn' && 'font-medium text-warn', qq.level === 'poor' && 'font-medium text-poor')}>{f(r.r2, 4)}</span> : '–'}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{r ? `${r.nGroups} / ${r.nFilms}` : '–'}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
  const dpTrend = trendPts('Dp'), ecTrend = trendPts('Ec')
  const cCompare = (
            <Card>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle>Comparison</CardTitle>
                  <CardDescription>Ticked series on one plot. Click a name to open that series.</CardDescription>
                </div>
                <CopyButton label="Copy table" onCopy={() => copySection(cmpSec())} />
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <div className={cn('grid gap-4', dpTrend.length >= 2 && 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}>
                  <CompareChart series={cmpSeries} />
                  {dpTrend.length >= 2 && <div className="grid content-start gap-3">
                    <TrendChart title={<>Penetration depth, D<sub>p</sub> <span className="font-normal text-muted-foreground">± SE</span></>} unit="µm" xLabel={varAxis} pts={dpTrend} />
                    <TrendChart title={<>Critical energy, E<sub>c</sub> <span className="font-normal text-muted-foreground">(range)</span></>} unit="mJ/cm²" xLabel={varAxis} pts={ecTrend} />
                  </div>}
                </div>
                {cmpTable}
                <p className="text-xs text-muted-foreground">D<sub>p</sub> and E<sub>c</sub> are plotted against the number in each series name (e.g. 40 vol.%, 45 vol.%). For a publication figure of them, use the Figure page.</p>
              </CardContent>
            </Card>
  )
  const cFigure = (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
              <Card className="min-w-0">
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <CardTitle>Publication figure</CardTitle>
                    <CardDescription>Printed size {figure.widthMm} × {figure.heightMm.toFixed(0)} mm · tick labels {figure.fontPt} pt, axis titles {figure.titlePt} pt, lines {figure.linePt} pt</CardDescription>
                  </div>
                  <Segmented label="Preview size" value={figZoom} onChange={setFigZoom} className="w-auto" options={[{ value: 'fit', label: 'Fit to window' }, { value: 'print', label: 'Printed size' }]} />
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="overflow-auto rounded-lg border bg-muted p-4">
                    <div className="mx-auto bg-white shadow-md" style={figZoom === 'print' ? { width: `${figure.widthMm}mm` } : { width: '100%', maxWidth: `calc(68vh * ${(figure.widthMm / figure.heightMm).toFixed(3)})` }}
                      dangerouslySetInnerHTML={{ __html: figure.svg.replace(/width="[^"]*mm" height="[^"]*mm"/, 'width="100%" style="display:block"') }} />
                  </div>
                  <p className="text-xs text-muted-foreground">{figZoom === 'fit' ? 'Enlarged to fit; the proportions of text, lines and plot are as printed. ' : 'At the size it will be printed (on a typical screen). '}Suggested caption: <i>{figCompare ? <>Working curves (C<sub>D</sub> vs ln E) of {shownFits.map(a => a.ser.name).join(', ')} with Jacobs fits; error bars ±1 SD</> : <>Working curve (C<sub>D</sub> vs ln E) with Jacobs fit; error bars ±1 SD{nRangeTxt}; I = {I} mW·cm⁻²</>}{oc.wavelength ? `, λ = ${oc.wavelength} nm` : ''}.</i></p>
                </CardContent>
              </Card>
              <Card className="self-start">
                <CardContent className="flex flex-col gap-5 p-5">
                  {multi && <div className="grid gap-1.5">
                    <Label>Figure of</Label>
                    <Segmented label="Figure of" value={figWhat} onChange={v => { setFigWhat(v); if (v === 'compare' && fig.colour === 'black') setF('colour', 'colour') }} options={[{ value: 'one', label: 'This series' }, { value: 'compare', label: `Comparison (${shownFits.length})` }]} />
                  </div>}
                  <div className="grid gap-1.5">
                    <Label htmlFor="fig-dest">Where is it going?</Label>
                    <select id="fig-dest" value={fig.custom ? 'custom' : fig.dest} onChange={e => { const v = e.target.value; if (v !== 'custom') setFig(o => ({ ...o, dest: v as Dest, custom: false, scale: 1 })) }}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                      {DESTS.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                      {fig.custom && <option value="custom">Custom size (fine-tuned)</option>}
                    </select>
                    <p className="text-xs text-muted-foreground">{fig.custom ? 'Set by hand below. Pick a destination to go back to automatic sizes.' : DESTS.find(d => d.id === fig.dest)?.hint}</p>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between"><Label htmlFor="fig-scale">Text and lines</Label><span className="text-xs tabular-nums text-muted-foreground">{fig.custom ? `${rf.fontPt} pt` : `${Math.round((fig.scale || 1) * 100)} %`}</span></div>
                    <input id="fig-scale" type="range" min="0.7" max="1.5" step="0.05" disabled={fig.custom} value={fig.scale || 1} onChange={e => setF('scale', Number(e.target.value))} className="w-full accent-[var(--primary)] disabled:opacity-40" aria-valuetext={`${Math.round((fig.scale || 1) * 100)} percent`} />
                    <div className="flex justify-between text-[11px] text-muted-foreground"><span>Smaller</span><button type="button" className="underline-offset-2 hover:underline disabled:opacity-40" disabled={fig.custom} onClick={() => setF('scale', 1)}>Reset</button><span>Larger</span></div>
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Font</Label>
                    <Segmented label="Font" value={fig.font} onChange={v => setF('font', v)} options={[{ value: 'Arial', label: 'Arial' }, { value: 'Times New Roman', label: 'Times New Roman' }]} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>{figCompare ? 'Lines and markers' : 'Colours'}</Label>
                    <Segmented label="Colours" value={fig.colour} onChange={v => setF('colour', v)} options={figCompare
                      ? [{ value: 'colour', label: 'A colour per series' }, { value: 'black', label: 'Black, line styles' }]
                      : [{ value: 'black', label: 'Black' }, { value: 'colour', label: 'Colour' }]} />
                    {figCompare && <p className="text-xs text-muted-foreground">{fig.colour === 'colour' ? 'Each series gets its own colour for points and line, plus its own marker shape.' : 'All black: series differ by marker shape and line style (solid, dashed, dotted…), for journals that print in black and white.'}</p>}
                  </div>
                  <div className="grid gap-0.5">
                    <Label className="mb-1">Show</Label>
                    {figCompare && <>
                      <Tick checked={!!fig.trendDp} onChange={v => setF('trendDp', v)}>Panel: D<sub>p</sub> against Series</Tick>
                      <Tick checked={!!fig.trendEc} onChange={v => setF('trendEc', v)}>Panel: E<sub>c</sub> against Series</Tick>
                      {(fig.trendDp || fig.trendEc) && <div className="grid gap-1 pl-6">
                        <Label htmlFor="panel-x" className="text-xs">x-axis title of the panels</Label>
                        <Input id="panel-x" value={varName} onChange={e => setVarName(e.target.value)} placeholder={autoAxis} className="h-8" />
                        <p className="text-[11px] text-muted-foreground">e.g. Solid loading (vol.%), Photoinitiator (wt.%), Irradiance (%). Use _ and ^ for sub/superscripts.</p>
                      </div>}
                      {(fig.trendDp || fig.trendEc) && trendPts('Dp').length < 2 && <p className="text-xs text-warn">Panels need at least two ticked series with a number in their names (e.g. 40 vol.%, 45 vol.%).</p>}
                      <Separator className="my-1" />
                    </>}
                    {SHOW.map(([k, l]) => <Tick key={String(k)} checked={!!fig[k]} onChange={v => setF(k, v as never)}>{l}</Tick>)}
                  </div>
                  <details open={fineTune} onToggle={e => setFineTune((e.target as HTMLDetailsElement).open)} className="rounded-lg border px-3 py-2">
                    <summary className="cursor-pointer select-none text-sm font-medium">Fine-tune size</summary>
                    <div className="mt-3 grid gap-3">
                      <p className="text-xs text-muted-foreground">Only if a journal asks for exact sizes. Changing these switches to a custom size.</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="grid gap-1"><Label htmlFor="fw" className="text-xs">Width (mm)</Label><Input id="fw" type="number" min="40" max="250" step="1" value={rf.widthMm} onChange={e => setFig(o => ({ ...resolveFig(o), custom: true, widthMm: Math.max(40, Math.min(250, Number(e.target.value) || 85)) }))} className="h-8" /></div>
                        <div className="grid gap-1"><Label htmlFor="fh" className="text-xs">Height (mm)</Label><Input id="fh" type="number" min="25" max="250" step="1" value={Math.round(rf.widthMm * rf.aspect)} onChange={e => setFig(o => { const r0 = resolveFig(o); return { ...r0, custom: true, aspect: Math.max(0.3, Math.min(1.5, (Number(e.target.value) || r0.widthMm * r0.aspect) / r0.widthMm)) } })} className="h-8" /></div>
                        <div className="grid gap-1"><Label htmlFor="fpt" className="text-xs">Tick labels (pt)</Label><Input id="fpt" type="number" min="5" max="40" step="0.5" value={rf.fontPt} onChange={e => setFig(o => ({ ...resolveFig(o), custom: true, fontPt: Math.max(5, Math.min(40, Number(e.target.value) || 8)) }))} className="h-8" /></div>
                        <div className="grid gap-1"><span className="text-xs font-medium">Axis titles</span><span className="flex h-8 items-center text-sm text-muted-foreground">{figure.titlePt} pt</span></div>
                      </div>
                    </div>
                  </details>
                  <div className="grid gap-2 border-t pt-4">
                    <div className="grid grid-cols-2 gap-2">
                      <CopyButton label="Copy PNG" icon={<ImageIcon />} onCopy={() => copyFigPng(600)} tip="600 dpi picture — paste into Word, PowerPoint or an email" />
                      <CopyButton label="Copy SVG" onCopy={copyFigSvg} tip="Vector figure — paste into Inkscape or Illustrator" />
                      <Button size="sm" variant="outline" disabled={!canDownload} onClick={async () => download(await setPngDpi(await figureToPng(figure.svg, figure.widthMm, 600), 600), figName + '.png')}><Download />Save PNG</Button>
                      <Button size="sm" variant="outline" disabled={!canDownload} onClick={() => download(new Blob([figure.svg], { type: 'image/svg+xml' }), figName + '.svg')}><Download />Save SVG</Button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">PNG is 600 dpi. SVG stays sharp at any size and opens in Inkscape, Illustrator, PowerPoint and Word.</p>
                  </div>
                </CardContent>
              </Card>
            </div>
  )
  const cLayer = (
            <Card>
              <CardHeader>
                <CardTitle>Exposure per layer</CardTitle>
                <CardDescription>From the fitted D<sub>p</sub> and E<sub>c</sub> <Tip content="E = Ec·exp(CD/Dp), t = E / I — the Jacobs equation used backwards."><Info className="inline size-3.5 align-[-2px]" /></Tip></CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                {!res || res.Dp <= 0 ? <p className="text-sm text-muted-foreground">Fit a working curve first.</p> : <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="grid gap-1.5"><Label htmlFor="lh" className="text-xs">Layer thickness (µm)</Label><Input id="lh" type="number" min="0" step="any" value={lh} onChange={e => setLh(e.target.value)} className="h-9" /></div>
                    <div className="grid gap-1.5"><Label htmlFor="ratio" className="text-xs">Cure depth ÷ layer thickness <Tip content="How deep each layer cures relative to its thickness. Above 1 it bonds into the layer below; 1.2–2 is common."><Info className="inline size-3.5 align-[-2px]" /></Tip></Label><Input id="ratio" type="number" min="0.5" step="0.05" value={ratio} onChange={e => setRatio(e.target.value)} className="h-9" /></div>
                    <div className="grid gap-1.5"><Label htmlFor="pI" className="text-xs">Printing irradiance (mW/cm²)</Label><Input id="pI" type="number" min="0" step="any" value={pI} placeholder={`${I} (same as the test)`} onChange={e => setPI(e.target.value)} className="h-9" /></div>
                  </div>
                  {chosen && (
                    <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-5">
                      <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
                        <div>
                          <div className="text-xs text-muted-foreground">Exposure time per layer</div>
                          <div className="text-5xl font-semibold tabular-nums">{f(chosen.t, chosen.t < 10 ? 2 : 1)} <span className="text-lg font-normal text-muted-foreground">s</span></div>
                        </div>
                        <div className="pb-1 text-sm text-muted-foreground tabular-nums">cures {f(chosen.CD, 1)} µm deep · {f(chosen.overcure, 1)} µm into the layer below · E = {f(chosen.E, 1)} mJ/cm²</div>
                      </div>
                      {(chosen.ratio < 1.1 || !chosen.inRange || chosen.beyond4Dp || chosen.ratio > 2.2) && <div className="flex flex-wrap gap-1.5">
                        {chosen.ratio < 1 && <Badge variant="poor">Cure depth below the layer: layers will not bond</Badge>}
                        {chosen.ratio >= 1 && chosen.ratio < 1.1 && <Badge variant="warn">Barely reaches the layer below</Badge>}
                        {!chosen.inRange && <Badge variant="warn">Outside the fitted range — extrapolated</Badge>}
                        {chosen.beyond4Dp && <Badge variant="poor">Cure depth above 4 D<sub>p</sub></Badge>}
                        {chosen.ratio > 2.2 && <Badge variant="warn">High overcure: watch for cracks</Badge>}
                      </div>}
                      <p className="text-xs text-muted-foreground">A starting point: it sets how deep the resin gels, not how strong the layer is. Bottom-up printers often need much longer — see “How to choose the ratio”.</p>
                    </div>
                  )}
                  <div className="flex flex-col divide-y rounded-lg border">
                    <details className="group px-4 py-3">
                      <summary className="cursor-pointer select-none text-sm font-medium">Compare ratios</summary>
                      <div className="mt-3 flex flex-col gap-2">
                        <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>C<sub>D</sub>/h</TableHead>
                        <TableHead className="text-right">C<sub>D</sub> (µm)</TableHead>
                        <TableHead className="text-right">Overcure (µm)</TableHead>
                        <TableHead className="text-right">E (mJ/cm²)</TableHead>
                        <TableHead className="text-right">Time (s)</TableHead>
                        <TableHead className="text-right">Interface dose</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {plans.map(p => (
                        <TableRow key={p.ratio} onClick={() => setRatio(String(p.ratio))} className={cn('cursor-pointer hover:bg-muted/50', Math.abs(p.ratio - Number(ratio)) < 1e-9 && 'bg-primary/10 hover:bg-primary/15')}>
                          <TableCell className="font-medium tabular-nums">{p.ratio.toFixed(2)}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(p.CD, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(p.overcure, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(p.E, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums font-medium">{f(p.t, 2)}</TableCell>
                          <TableCell className="text-right tabular-nums">{f(p.interfaceX, 2)} × E<sub>c</sub></TableCell>
                          <TableCell className="whitespace-nowrap text-right">{!p.inRange ? <Badge variant="warn">Extrapolated</Badge> : p.beyond4Dp ? <Badge variant="poor">&gt; 4 D<sub>p</sub></Badge> : p.ratio > 2.2 ? <Badge variant="warn">High overcure</Badge> : null}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">Click a row to use it. Interface dose: energy reaching the bottom of the new layer, as a multiple of E<sub>c</sub>.</p>
                          <CopyButton label="Copy table" onCopy={() => copySection(layerSec())} />
                        </div>
                      </div>
                    </details>
                    <details className="group px-4 py-3">
                      <summary className="cursor-pointer select-none text-sm font-medium">How to choose the ratio</summary>
                      <div className="mt-3 text-sm"><ul className="flex list-disc flex-col gap-1.5 pl-4 text-muted-foreground">
                      <li><span className="text-foreground">The ratio is a starting point, not a printing time.</span> The working curve shows where the resin gels, not how strong the layer is at the joint. Ratios of 1.5–2 suit top-down printers best. Bottom-up printers peel every layer off the vat film, and highly loaded or high-refractive-index suspensions (e.g. zirconia) cure less well at the joint, so they often need far more exposure. Find it with printing tests on your own printer.</li>
                      <li><span className="text-foreground">C<sub>D</sub> must exceed the layer thickness for layers to bond.</span> Stereolithography practice cures deeper than the layer for adhesion, except on down-facing surfaces, where cure depth is kept equal to the layer thickness <sup>[10]</sup>.</li>
                      <li><span className="text-foreground">More overcure: better bonding and conversion, worse accuracy.</span> In alumina vat printing, a deeper cure improved interlayer adhesion and surface finish but lowered forming accuracy; excessive cure depth reduced monomer conversion and left internal stress in the green body <sup>[11]</sup>.</li>
                      <li><span className="text-foreground">Too much overcure can crack parts.</span> For hydroxyapatite DLP, ratios of 2.3–3.4 gave delamination and cracks; the best flexural strength was at C<sub>D</sub>/h = 1.6 <sup>[12]</sup>. Optimum ratios depend on the slurry and debinding, so treat these as starting points.</li>
                      <li><span className="text-foreground">Overcure grows overhangs and edges.</span> Down-facing surfaces gain the overcure depth below the intended layer, and in ceramic suspensions the cured width also broadens with dose <sup>[6]</sup>. More conversion also means more polymerisation shrinkage.</li>
                      <li><span className="text-foreground">Print at the irradiance you calibrated at.</span> The calculation assumes only energy matters (E = I·t); in ceramic vat printing, cure depth at equal energy changed with intensity <sup>[7]</sup>.</li>
                    </ul></div>
                    </details>
                    {chosen && <details className="group px-4 py-3">
                      <summary className="cursor-pointer select-none text-sm font-medium">Details for this layer</summary>
                      <dl className="mt-3 grid max-w-md grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Cure depth</dt><dd className="text-right tabular-nums">{f(chosen.CD, 1)} µm</dd>
                        <dt className="text-muted-foreground">Overcure</dt><dd className="text-right tabular-nums">{f(chosen.overcure, 1)} µm{chosen.layersReached > 1 ? ` (${chosen.layersReached} layers)` : ''}</dd>
                        <dt className="text-muted-foreground">Energy per layer</dt><dd className="text-right tabular-nums">{f(chosen.E, 1)} mJ/cm² at {printI} mW/cm²</dd>
                        <dt className="text-muted-foreground"><Tip content="Energy reaching the bottom of the new layer (the bond line), as a multiple of Ec. Below 1 the layer does not reach the one beneath it."><span className="underline decoration-dotted underline-offset-2">Dose at the layer interface</span></Tip></dt><dd className="text-right tabular-nums">{f(chosen.interfaceX, 2)} × E<sub>c</sub></dd>
                        <dt className="text-muted-foreground"><Tip content="Total energy a buried interface collects from all the layers printed above it, as a multiple of Ec. Assumes the cured resin absorbs light like the liquid."><span className="underline decoration-dotted underline-offset-2">Total dose once buried</span></Tip></dt><dd className="text-right tabular-nums">{f(chosen.cumulativeX, 1)} × E<sub>c</sub></dd>
                      </dl>
                    </details>}
                    {chosen && res && (() => {
                      // EXPERIMENTAL: worst-case growth of down-facing surfaces from light of all later layers (Jacobs / Beer–Lambert)
                      const h = Number(lh), Dp = res.Dp, extra = (x: number) => Dp * Math.log(1 / (1 - Math.exp(-x / Dp)))
                      const grow = (oc: number) => oc + extra(h)
                      return <details className="group px-4 py-3">
                        <summary className="cursor-pointer select-none text-sm font-medium">Overhang growth, worst case <Badge variant="warn" className="ml-1.5 align-[1px]">Experimental</Badge></summary>
                        <div className="mt-3 flex max-w-2xl flex-col gap-3 text-sm">
                          <p className="text-muted-foreground">Light from every layer printed later also passes through an overhang and can keep curing resin below it. Counting all of it, the underside of an overhang grows by:</p>
                          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                            <div><span className="text-3xl font-semibold tabular-nums">{f(grow(chosen.overcure), 0)}</span> <span className="text-muted-foreground">µm in total</span></div>
                            <div className="text-muted-foreground tabular-nums">= {f(chosen.overcure, 0)} µm overcure of the layer itself + {f(extra(h), 0)} µm from the layers above</div>
                          </div>
                          <Table>
                            <TableHeader><TableRow>
                              <TableHead>C<sub>D</sub>/h</TableHead><TableHead className="text-right">Overcure (µm)</TableHead><TableHead className="text-right">Overhang growth (µm)</TableHead>
                            </TableRow></TableHeader>
                            <TableBody>{plans.map(p2 => (
                              <TableRow key={p2.ratio} className={cn(Math.abs(p2.ratio - Number(ratio)) < 1e-9 && 'bg-primary/10')}>
                                <TableCell className="tabular-nums">{p2.ratio.toFixed(2)}</TableCell>
                                <TableCell className="text-right tabular-nums">{f(p2.overcure, 0)}</TableCell>
                                <TableCell className="text-right tabular-nums font-medium">{f(grow(p2.overcure), 0)}</TableCell>
                              </TableRow>))}</TableBody>
                          </Table>
                          <p className="text-xs text-muted-foreground">Extra growth = D<sub>p</sub>·ln[1 / (1 − e<sup>−h/D<sub>p</sub></sup>)], the dose of all later layers summed (Beer–Lambert, as in Jacobs’ working-curve model). A worst case: it assumes the resin keeps reciprocity, that cured layers absorb like liquid resin, no scattering (scattering in ceramic slurries changes it), and that uncured resin stays under the overhang. Treat it as an upper estimate, not a measurement.</p>
                        </div>
                      </details>
                    })()}
                  </div>
                </>}
              </CardContent>
            </Card>
  )
  // problems only: good things stay quiet
  const issues: { level: 'warn' | 'poor'; text: React.ReactNode }[] = res ? [
    ...(q && q.level !== 'good' && gs.filter(g => g.valid && g.include).length >= 4 ? [{ level: 'poor' as const, text: <>The straight line doesn’t fit well. If the highest exposures level off, click <b>Find linear region</b> on the Working curve page to fit only the straight part.</> }] : []),
    ...(res.Dp <= 0 ? [{ level: 'poor' as const, text: 'Slope is not positive: cure depth should rise with exposure.' }] : []),
    ...(res.Dp > 0 && res.CDmax / res.Dp > 4 ? [{ level: 'warn' as const, text: <>Deepest fitted C<sub>D</sub> is {(res.CDmax / res.Dp).toFixed(1)} D<sub>p</sub> (Jacobs: below about 4). Those points may sit where the curve bends.</> }] : []),
    ...(nPoor > 0 ? [{ level: 'poor' as const, text: <>{nPoor} exposure time{nPoor > 1 ? 's have' : ' has'} fewer than {GOOD_N} films.</> }] : []),
    ...(sp && sp.level !== 'good' ? [{ level: (sp.level === 'poor' ? 'poor' : 'warn') as 'warn' | 'poor', text: <>Exposure spacing: {sp.label.toLowerCase()}. {sp.note}</> }] : []),
    ...(nfc && nfc.level !== 'good' ? [{ level: 'poor' as const, text: <>{nfc.note.split('E_c').flatMap((t, k) => k ? [<span key={k}>E<sub>c</sub></span>, t] : [t])}</> }] : []),
  ] : []
  const resultsBig = res && q && (
    <div className="grid gap-3">
      <div>
        <div className="text-xs text-muted-foreground">Penetration depth, D<sub>p</sub></div>
        <div className="text-3xl font-semibold tabular-nums">{f(res.Dp, 1)} <span className="text-base font-normal text-muted-foreground">µm</span></div>
        {Number.isFinite(res.seDp) && <div className="text-xs text-muted-foreground tabular-nums">± {f(res.seDp, 1)} µm</div>}
      </div>
      <div>
        <div className="text-xs text-muted-foreground">Critical energy, E<sub>c</sub></div>
        <div className="text-3xl font-semibold tabular-nums">{f(res.Ec, res.Ec < 10 ? 2 : 1)} <span className="text-base font-normal text-muted-foreground">mJ/cm²</span></div>
        {Number.isFinite(res.seLnEc) && <div className="text-xs text-muted-foreground tabular-nums">{f(res.EcLo, 2)} – {f(res.EcHi, 2)} mJ/cm²</div>}
      </div>
      <div>
        <div className="text-xs text-muted-foreground">R²</div>
        <div className="flex items-center gap-2">
          <span className={cn('text-xl font-semibold tabular-nums', q.level === 'warn' && 'text-warn', q.level === 'poor' && 'text-poor')}>{f(res.r2, 4)}</span>
          {q.level !== 'good' && <Badge variant={q.level}>{q.label}</Badge>}
        </div>
        {q.level !== 'good' && <div className="mt-0.5 text-xs text-muted-foreground">{q.note}</div>}
      </div>
    </div>
  )
  const cResults = (
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <CardTitle>Results</CardTitle>
                {res && <CopyButton label="Copy" onCopy={() => copySection(resultsSec())} tip="Dp, Ec, R² and uncertainties as a table" />}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {res && q ? <>
                  {resultsBig}
                  {issues.length > 0 && <div className="flex flex-col gap-2">
                    {issues.map((x, k) => <p key={k} className={cn('flex gap-1.5 text-xs', x.level === 'poor' ? 'text-poor' : 'text-warn')}><AlertTriangle className="size-3.5 shrink-0 translate-y-0.5" /><span>{x.text}</span></p>)}
                  </div>}
                  <details className="group text-sm">
                    <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">Details</summary>
                    <div className="mt-3 flex flex-col gap-3">
                      <div className="grid gap-1.5">
                        <span className="text-xs text-muted-foreground">Fit using <Tip content="Means: one point per exposure time, each counts equally. All measurements: every film is a point (as in the NIST interlaboratory study), so times with more films count more."><Info className="inline size-3.5 align-[-2px]" /></Tip></span>
                        <Segmented label="Fit using" value={mode} onChange={setMode} options={[{ value: 'means', label: 'Means' }, { value: 'raw', label: 'All measurements' }]} />
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Fitted E</dt><dd className="text-right tabular-nums">{f(res.Emin, 1)} – {f(res.Emax, 1)} mJ/cm²</dd>
                        <dt className="text-muted-foreground">Fitted C<sub>D</sub></dt><dd className="text-right tabular-nums">{f(res.CDmin, 1)} – {f(res.CDmax, 1)} µm</dd>
                        <dt className="text-muted-foreground">Used</dt><dd className="text-right tabular-nums">{res.nGroups} of {gs.filter(g => g.valid).length} times, {res.nFilms} films</dd>
                        <dt className="text-muted-foreground">ln E<sub>c</sub></dt><dd className="text-right tabular-nums">{f(res.lnEc, 3)}</dd>
                        <dt className="text-muted-foreground">Intercept</dt><dd className="text-right tabular-nums">{f(res.b, 1)} µm</dd>
                        {res.Dp > 0 && <><dt className="text-muted-foreground">Deepest C<sub>D</sub> / D<sub>p</sub></dt><dd className="text-right tabular-nums">{(res.CDmax / res.Dp).toFixed(1)}</dd></>}
                        {sp && <><dt className="text-muted-foreground">Spacing</dt><dd className="text-right">{sp.label}</dd></>}
                        {nfc && <><dt className="text-muted-foreground">No-film check</dt><dd className="text-right">{nfc.level === 'good' ? 'Consistent' : 'Inconsistent'}</dd></>}
                      </dl>
                      <p className="text-xs text-muted-foreground">D<sub>p</sub> ± standard error of the slope; E<sub>c</sub> range from ±1 SE of ln E<sub>c</sub>. Values apply only within the fitted range.</p>
                      {res.n === 2 && <p className="text-xs text-muted-foreground">With only 2 points no uncertainty can be estimated.</p>}
                    </div>
                  </details>
                </> : <p className="text-sm text-muted-foreground">Enter at least two exposure times with thicknesses.</p>}
              </CardContent>
            </Card>
  )
  // one line for the other pages
  const resultStrip = res && q && (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border bg-card px-4 py-2.5 text-sm">
      <span><span className="text-muted-foreground">D<sub>p</sub></span> <b className="tabular-nums">{f(res.Dp, 1)}</b> <span className="text-muted-foreground">µm</span></span>
      <span><span className="text-muted-foreground">E<sub>c</sub></span> <b className="tabular-nums">{f(res.Ec, res.Ec < 10 ? 2 : 1)}</b> <span className="text-muted-foreground">mJ/cm²</span></span>
      <span><span className="text-muted-foreground">R²</span> <b className={cn('tabular-nums', q.level === 'warn' && 'text-warn', q.level === 'poor' && 'text-poor')}>{f(res.r2, 4)}</b>{q.level !== 'good' && <Badge variant={q.level} className="ml-1.5">{q.label}</Badge>}</span>
      {issues.length > 0 && <span className="flex items-center gap-1 text-xs text-warn"><AlertTriangle className="size-3.5" />{issues.length} thing{issues.length > 1 ? 's' : ''} to check</span>}
      <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setStep('curve')}>See the working curve<ChevronRight /></Button>
    </div>
  )
  const planTips = (
                <ul className="flex list-disc flex-col gap-2 pl-4 text-muted-foreground">
                  <li><span className="text-foreground">Multiply, don’t add.</span> The fit is a straight line in ln E, so step each exposure by the same <i>factor</i> (e.g. ×1.5 or ×2). The second NIST interlaboratory study spaced its exposures logarithmically for exactly this reason, to give evenly spaced points on the semilog plot <sup>[3]</sup>. Even or odd values make no difference.</li>
                  <li><span className="text-foreground">Shortest exposure:</span> the first that gives a film you can lift and measure. Resins rich in monofunctional monomers (e.g. ACMO, IBOA, CTFA) gel late and may not form a film at all at 2–3 s — enter 0 for those rows; they are kept on record and left out of the fit. Thin, soft films read low with contact tools: callipers and micrometers compress soft samples <sup>[4, 5]</sup>, so prefer optical or low-force measurement.</li>
                  <li><span className="text-foreground">Longest exposure:</span> Jacobs recommended keeping cure depth below about 4 D<sub>p</sub> <sup>[4]</sup>. Beyond that, curves often bend away from the straight line <sup>[2, 4]</sup>. In ceramic suspensions, cure depth has been found to stay semilogarithmic, but the cured width broadens with dose <sup>[6]</sup>.</li>
                  <li><span className="text-foreground">Keep geometry and irradiance fixed:</span> in ceramic vat photopolymerization, cure depth at the same energy changed with sample shape, size and intensity <sup>[7]</sup>. Use one pattern size and one irradiance for the whole series, and record them.</li>
                  <li><span className="text-foreground">Range and count:</span> no published standard yet — an ASTM test method is in development (work item WK98873) <sup>[8]</sup>. Rule of thumb, not from a paper: 5–7 exposure levels spanning at least 5×, ideally 8–10×, with ≥{GOOD_N} replicate films each.</li>
                </ul>
  )
  const planModal = planOpen && (
    <Modal labelId="plan-title" size="md" title="Plan exposure times" onClose={() => setPlanOpen(false)}
      description="Exposure times spaced by the same factor give evenly spaced points on the working-curve plot.">
      <div className="flex flex-col gap-3 text-sm">
                <div className="grid grid-cols-3 gap-2">
                  <div className="grid gap-1"><Label htmlFor="pmin" className="text-xs">Shortest (s)</Label><Input id="pmin" type="number" min="0" step="any" value={pMin} onChange={e => setPMin(e.target.value)} className="h-8" /></div>
                  <div className="grid gap-1"><Label htmlFor="pmax" className="text-xs">Longest (s)</Label><Input id="pmax" type="number" min="0" step="any" value={pMax} onChange={e => setPMax(e.target.value)} className="h-8" /></div>
                  <div className="grid gap-1"><Label htmlFor="pn" className="text-xs">Levels</Label><Input id="pn" type="number" min="2" max="12" step="1" value={pN} onChange={e => setPN(e.target.value)} className="h-8" /></div>
                </div>
                {plan.length ? <>
                  <div className="rounded-md border bg-muted/50 px-3 py-2">
                    <div className="text-xs text-muted-foreground">Suggested times (×{Math.pow(Number(pMax) / Number(pMin), 1 / (plan.length - 1)).toFixed(2)} each step)</div>
                    <div className="font-mono text-sm">{plan.join(', ')} s</div>
                    {!Ibad && <div className="text-xs text-muted-foreground">E = {plan.map(t => +(t * Inum).toPrecision(3)).join(', ')} mJ/cm²</div>}
                  </div>
                  {(() => {
                    const planRows = () => plan.map((t, k) => ({ id: k + 1, time: String(t), values: '', include: true }))
                    const replace = () => { setUndo({ I, rows }); setRows(planRows()); setPlanOpen(false); setStep('data'); showToast(`Table ready with ${plan.length} exposure times — enter the thicknesses`) }
                    const asNew = () => { const x: Ser = { ...newSer(uniqueName(`Series ${series.length + 1}`), I), rows: planRows() }; setSeries(ss => [...ss, x]); setAct(series.length); setPlanOpen(false); setStep('data'); showToast(`Added ${x.name} with ${plan.length} exposure times`) }
                    return gs.some(g => g.valid)
                      ? <div className="flex flex-wrap gap-2"><Button size="sm" onClick={asNew}>Use for a new series</Button><Button size="sm" variant="outline" onClick={replace}>Replace this table</Button></div>
                      : <Button size="sm" onClick={replace}>Use these times in the table</Button>
                  })()}
                </> : <p className="text-xs text-poor">Enter a shortest time above zero, a longer longest time, and at least 2 levels.</p>}
        <details className="rounded-lg border px-3 py-2">
          <summary className="cursor-pointer select-none font-medium">Why these times? Choosing the range</summary>
          <div className="mt-2">
                {planTips}
            <p className="mt-2 text-xs text-muted-foreground">References are listed under Help and method.</p>
          </div>
        </details>
      </div>
    </Modal>
  )
  const cMethod = (
            <Card>
              <CardHeader><CardTitle>Method</CardTitle><CardDescription>Jacobs working-curve equation</CardDescription></CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <div className="overflow-x-auto"><TeX display tex={String.raw`\begin{aligned} C_D &= D_p \ln\!\left(\frac{E}{E_c}\right) \\ &= D_p \ln E - D_p \ln E_c \end{aligned}`} /></div>
                <div className="overflow-x-auto"><TeX display tex={String.raw`E = I\,t \quad [\mathrm{mJ/cm^2} = \mathrm{mW/cm^2}\times\mathrm{s}]`} /></div>
                <p className="text-muted-foreground">A straight line is fitted to <TeX tex="C_D" /> (the mean per exposure time, or every film) against <TeX tex="\ln E" />. The slope is <TeX tex="D_p" />; the line crosses <TeX tex="C_D = 0" /> at <TeX tex="\ln E_c" />, so <TeX tex="E_c = \exp(-\text{intercept}/D_p)" />.</p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>Valid only for R² ≥ 0.98:</span>
                  <Badge variant="good">Good ≥ 0.99</Badge><Badge variant="warn">Acceptable 0.98–0.99</Badge><Badge variant="poor">Not acceptable &lt; 0.98</Badge>
                </div>
                <p className="text-muted-foreground"><span className="text-foreground">Fit only the linear region.</span> Real curves often level off or bend at high exposure. Including those points changes D<sub>p</sub> and E<sub>c</sub> by up to about 3× <sup>[2]</sup>, so exclude them and report the fitted range.</p>
                <p className="text-muted-foreground"><span className="text-foreground">D<sub>p</sub> and E<sub>c</sub> are calibration values.</span> Heat from the reaction, oxygen inhibition, intensity effects and a broad light spectrum are absorbed into the fitted numbers, so a good fit does not mean D<sub>p</sub> equals the optical penetration depth <sup>[9]</sup>. Use them only for the same resin, light source and conditions, within the fitted range.</p>
                <ol className="flex list-decimal flex-col gap-1 pl-5 text-xs text-muted-foreground">
                  <li>P. F. Jacobs, <i>Rapid Prototyping &amp; Manufacturing: Fundamentals of Stereolithography</i>, SME, 1992.</li>
                  <li>T. J. Kolibaba et al., Results of an interlaboratory study on the working curve in vat photopolymerization, <i>Addit. Manuf.</i> 84 (2024) 104082.</li>
                  <li>T. J. Kolibaba et al., Results of an interlaboratory study on the working curve in vat photopolymerization II: Towards a standardized method, <i>Addit. Manuf.</i> 110 (2025) 104919.</li>
                  <li>J. Bennett, Measuring UV curing parameters of commercial photopolymers used in additive manufacturing, <i>Addit. Manuf.</i> 18 (2017) 203–212.</li>
                  <li>NIST, A practical guide to hydrogel working curves for bioprinting (contact methods underestimate cure depth of soft samples).</li>
                  <li>S. P. Gentry, J. W. Halloran, Depth and width of cured lines in photopolymerizable ceramic suspensions, <i>J. Eur. Ceram. Soc.</i> 33 (2013) 1981–1988.</li>
                  <li>N. Pestian, J. Gockel, Factors affecting measurement of cure depth and excess width for ceramic vat photopolymerization, euspen (2025).</li>
                  <li>ASTM WK98873, New Test Method for Vat Photopolymerization Cure Depth Measurement (in development).</li>
                  <li>Y. Hu, R. Robinson, C. N. Bowman, Benefits and limits of the Jacobs working curve: a kinetics-grounded reassessment, <i>Mater. Adv.</i> 7 (2026) 8816.</li>
                  <li>3D Systems stereolithography patents, e.g. US 5,609,813 and US 6,036,911 (cure depth exceeding layer thickness for adhesion; equal to it on down-facing regions).</li>
                  <li>X. Li et al., Selection strategy of curing depth for vat photopolymerization 3D printing of Al<sub>2</sub>O<sub>3</sub> ceramics, <i>Addit. Manuf.</i> 88 (2024) 104240.</li>
                  <li>M. Mohammadi, B. Coppola, L. Montanaro, P. Palmero, Digital light processing of high-strength hydroxyapatite ceramics: role of particle size and printing parameters on microstructural defects and mechanical properties, <i>J. Eur. Ceram. Soc.</i> 43 (2023) 2761–2772.</li>
                </ol>
              </CardContent>
            </Card>
  )
  const hasData = gs.some(g => g.valid)
  // shown on pages 2–4 until there is something to fit
  const noData = (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
        <div className="text-base font-semibold">Nothing to show yet</div>
        <p className="max-w-md text-sm text-muted-foreground">
          {Ibad ? <>Enter the <b className="text-foreground">irradiance</b> and </> : <>Enter </>}at least <b className="text-foreground">two exposure times</b> with their film thicknesses on the first page{multi ? <> for <b className="text-foreground">{cur.name}</b></> : ''}. The working curve, D<sub>p</sub> and E<sub>c</sub> appear as soon as you do.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={() => setStep('data')}><ChevronLeft />Go to Test and data</Button>
          {!hasData && <Button size="sm" variant="outline" onClick={openTest}><FolderOpen />Open a saved test</Button>}
        </div>
      </CardContent>
    </Card>
  )
  const STEPS = [
    { id: 'data', n: 1, label: 'Test and data' },
    { id: 'curve', n: 2, label: 'Working curve' },
    { id: 'print', n: 3, label: 'Printing exposure' },
    { id: 'figure', n: 4, label: 'Figure' },
  ] as const
  const side = (icon: React.ReactNode, label: string, onClick: () => void, hint?: string, active = false) => (
    <button type="button" onClick={onClick} title={hint} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer [&_svg]:size-4 [&_svg]:shrink-0', active && 'bg-muted font-medium')}>
      {icon}<span className="flex-1">{label}</span>{hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </button>
  )
  const guide = (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle>Start a working curve</CardTitle>
        <CardDescription>Three steps. Everything updates as you type; nothing needs a Calculate button.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            ['Enter the irradiance', 'Measured at the resin surface, in mW/cm². Add the other test conditions if you like.'],
            ['Add the film thicknesses', 'One row per exposure time. Type them, or paste cells from Excel or Origin into the table.'],
            [<>Read D<sub>p</sub> and E<sub>c</sub></>, 'Open “Working curve”, check the R² rating, and use “Find linear region” if the curve levels off.'],
          ].map(([t, d], k) => (
            <li key={k} className="flex gap-3 rounded-lg border p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{k + 1}</span>
              <span className="flex flex-col gap-1"><span className="text-sm font-medium">{t}</span><span className="text-xs text-muted-foreground">{d}</span></span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={openTest}><FolderOpen />Open a saved test</Button>
          <Button size="sm" variant="outline" asChild><a href={EXAMPLES_URL} target="_blank" rel="noopener noreferrer"><Download />Download example data</a></Button>
          <Button size="sm" variant="outline" onClick={() => setPlanOpen(true)}><CalendarRange />Plan exposure times</Button>
          <CopyButton label="Copy blank template for Excel" icon={<FileSpreadsheet />} onCopy={() => copySection(templateSec())} />
        </div>
      </CardContent>
    </Card>
  )
  const title = testName.trim() || 'Untitled test'

  return (
    <TooltipProvider>
      <div className="grid min-h-screen grid-cols-[13.5rem_minmax(0,1fr)] max-[720px]:grid-cols-1">
        <aside className="sticky top-0 flex h-screen flex-col gap-1 border-r bg-card px-3 py-4 max-[720px]:static max-[720px]:h-auto max-[720px]:border-r-0 max-[720px]:border-b">
          <div className="mb-3 px-2.5">
            <div className="text-lg font-semibold leading-tight">{APP_NAME}</div>
            <div className="text-xs text-muted-foreground">v{APP_VERSION} · D<sub>p</sub> and E<sub>c</sub> from cure depth</div>
          </div>
          {side(<FilePlus />, 'New', newTest, 'Ctrl+N')}
          {side(<FolderOpen />, 'Open…', openTest, 'Ctrl+O')}
          {side(<Save />, 'Save', () => saveTest(), 'Ctrl+S')}
          {side(<HelpCircle />, 'Help', () => setStep('help'), undefined, step === 'help')}
          <div className="flex-1" />
          {side(<Settings />, 'Settings', () => setSettingsOpen(true))}
        </aside>

        <main className="min-w-0 px-5 py-5 max-[720px]:px-3">
          {nativeFailed && <div className="mb-4 rounded-lg border border-poor/40 bg-poor/10 px-4 py-3 text-sm">The app's file helper did not start, so saving and opening files won't work. Close the app and open it again.</div>}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-baseline gap-2">
              <h1 className="min-w-0 text-xl font-semibold tracking-tight"><EditableText label="Test name" value={testName} onChange={setTestName} placeholder="Untitled test" inputClassName="h-8 w-80 text-xl font-semibold" /></h1>
              {dirty && <span className="whitespace-nowrap text-xs text-muted-foreground">· unsaved changes</span>}
            </div>
            {step !== 'help' && <div className="order-last w-full">{seriesPicker}</div>}
            <nav className="flex flex-wrap gap-1 rounded-lg border bg-card p-1" aria-label="Steps">
              {STEPS.map(s => (
                <button key={s.id} type="button" onClick={() => setStep(s.id)} aria-current={step === s.id ? 'step' : undefined}
                  className={cn('flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', step === s.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                  <span className={cn('flex size-5 items-center justify-center rounded-full text-[11px] font-semibold', step === s.id ? 'bg-primary-foreground/20' : 'bg-muted')}>{s.n}</span>{s.label}
                </button>
              ))}
            </nav>
          </div>

          {step === 'help' ? (
            <div className="grid max-w-4xl gap-5">
              <Card>
                <CardHeader><CardTitle>Getting started</CardTitle><CardDescription>A working curve in six steps</CardDescription></CardHeader>
                <CardContent className="grid gap-6 text-sm lg:grid-cols-2">
                  <ol className="flex list-decimal flex-col gap-2 pl-5">
                    <li><b>Cure films</b> of your resin at several exposure times (e.g. 2, 3, 4.5, 7, 10 s), 5 or more films per time, and measure their thickness in µm.</li>
                    <li><b>Test and data:</b> enter the irradiance at the resin surface (mW/cm²), then one row per exposure time with the film thicknesses separated by commas. Or paste the cells from Excel or Origin with <b>Paste data</b>. Type 0 for an exposure that gave no film.</li>
                    <li><b>Working curve:</b> check R². If the highest exposures level off, click <b>Find linear region</b> — only the straight part is fitted. Untick a row's <i>Fit</i> box to leave it out by hand.</li>
                    <li><b>Read D<sub>p</sub> and E<sub>c</sub></b> from Results. Red or amber notes tell you what to check.</li>
                    <li><b>Printing exposure:</b> enter your layer thickness to get the exposure time per layer.</li>
                    <li><b>Figure</b> for your notes or a paper; <b>Save</b> keeps everything in one .csv file.</li>
                  </ol>
                  <div className="flex flex-col gap-3">
                    <div className="font-medium">Words used in the app</div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                      <dt className="font-medium">E</dt><dd className="text-muted-foreground">Exposure dose, irradiance × time (mJ/cm²).</dd>
                      <dt className="font-medium">C<sub>D</sub></dt><dd className="text-muted-foreground">Curing depth: the thickness of the cured film.</dd>
                      <dt className="font-medium">D<sub>p</sub></dt><dd className="text-muted-foreground">Penetration depth: how deep the light reaches. Each ×2.7 more dose cures D<sub>p</sub> deeper.</dd>
                      <dt className="font-medium">E<sub>c</sub></dt><dd className="text-muted-foreground">Critical energy: the smallest dose that starts to cure the resin.</dd>
                      <dt className="font-medium">R²</dt><dd className="text-muted-foreground">How well the straight line fits (1 = perfect). Below 0.98 the values are not reliable.</dd>
                      <dt className="font-medium">SD / SE</dt><dd className="text-muted-foreground">Standard deviation of the films / standard error of a fitted value.</dd>
                      <dt className="font-medium">Series</dt><dd className="text-muted-foreground">One set of exposures on one resin. Add more series to compare resins.</dd>
                    </dl>
                  </div>
                </CardContent>
              </Card>
              {cMethod}
              <Card>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-1"><CardTitle>Planning exposures</CardTitle><CardDescription>How to choose the exposure times</CardDescription></div>
                  <Button size="sm" variant="outline" onClick={() => setPlanOpen(true)}><CalendarRange />Open the exposure planner</Button>
                </CardHeader>
                <CardContent className="text-sm">{planTips}</CardContent>
              </Card>
            </div>
          ) : (
            <div className={cn('grid gap-5', step === 'curve' && !(multi && curveView === 'compare') && res && 'xl:grid-cols-[minmax(0,1fr)_18rem]')}>
              <div className="flex min-w-0 flex-col gap-5">
                {(step === 'data' || step === 'print') && resultStrip}
                {step === 'data' && <>{!hasData && !multi && guide}{cSeries}{cTest}</>}
                {step === 'curve' && multi && <Segmented label="Show" className="w-auto self-start" value={curveView} onChange={setCurveView} options={[{ value: 'one', label: <>This series: {cur.name}</> }, { value: 'compare', label: `Compare series (${shownFits.length})` }]} />}
                {step === 'curve' && (multi && curveView === 'compare' ? (shownFits.some(a => a.res) ? cCompare : noData) : res ? cCurve : noData)}
                {step === 'print' && (res ? cLayer : noData)}
                {step === 'figure' && ((figCompare ? shownFits.some(a => a.res) : res) ? cFigure : noData)}
                <div className="flex justify-between gap-2">
                  {step !== 'data' ? <Button variant="outline" size="sm" onClick={() => setStep(STEPS[STEPS.findIndex(s => s.id === step) - 1].id)}><ChevronLeft />Back</Button> : <span />}
                  {step !== 'figure' && <Button size="sm" onClick={() => setStep(STEPS[STEPS.findIndex(s => s.id === step) + 1].id)}>Next: {STEPS[STEPS.findIndex(s => s.id === step) + 1].label}<ChevronRight /></Button>}
                </div>
              </div>
              {step === 'curve' && !(multi && curveView === 'compare') && res && <div className="flex flex-col gap-5 xl:sticky xl:top-5 xl:self-start">
                {cResults}
              </div>}
            </div>
          )}
        </main>
      </div>

      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg border bg-card px-4 py-2 text-sm shadow-lg">{toast}</div>}

      {ioModal}
      {settingsOpen && (
        <Modal labelId="set-title" title="Settings" onClose={() => setSettingsOpen(false)}>
          <div className="flex flex-col gap-5">
            <div className="grid gap-1.5"><Label>Appearance</Label>
              <Segmented label="Appearance" value={theme} onChange={setTheme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Same as Windows' }]} /></div>
            <div className="grid gap-1.5"><Label>Text size</Label>
              <Segmented label="Text size" value={textSize} onChange={setTextSize} options={[{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }, { value: 'xlarge', label: 'Extra large' }]} /></div>
            <Tick checked={cb} onChange={setCb}>Colour-blind friendly colours</Tick>
            <p className="text-xs text-muted-foreground">Copy and paste formats are under Import &amp; export on the first page.</p>
          </div>
        </Modal>
      )}
      {planModal}
      {mapper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" data-slot="dialog-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="map-title" className="flex max-h-[92vh] w-full max-w-5xl flex-col gap-3 overflow-hidden rounded-xl border bg-card p-5 shadow-xl"
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setMapper(null) } }}>
            <h2 id="map-title" className="text-lg font-semibold">Choose what each column is</h2>
            <ColumnMapper key={mapper.text + mapper.source} initialText={mapper.text} source={mapper.source}
              canAddSeries={gs.some(g => g.valid)} onCancel={() => setMapper(null)} onLoad={(m, asNew) => loadMapped(m, mapper.at, mapper.name, asNew)} />
          </div>
        </div>
      )}

      {dlg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" data-slot="dialog-overlay" onMouseDown={e => { if (e.target === e.currentTarget && dlg.kind === 'message') setDlg(null) }}>
          <div role="dialog" aria-modal="true" aria-labelledby="dlg-title" className="flex max-h-[90vh] w-full max-w-md flex-col gap-4 overflow-auto rounded-xl border bg-card p-5 shadow-xl"
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setDlg(null) } }}>
            {dlg.kind === 'name' && (
              <form className="flex flex-col gap-4" onSubmit={async e => {
                e.preventDefault(); const n = nameDraft.trim(); if (!n) return
                const after = dlg.after; setDlg(null)
                if (await writeTest(n) && after) setTimeout(after, 0)
              }}>
                <div id="dlg-title" className="text-lg font-semibold">Save test</div>
                <div className="grid gap-1.5">
                  <Label htmlFor="dlg-name">Test name</Label>
                  <Input id="dlg-name" autoFocus value={nameDraft} onChange={e => setNameDraft(e.target.value)} placeholder="Alumina 50 vol%, ACMO-HDDA, 405 nm" />
                  <span className="text-xs text-muted-foreground">Saved as <span className="font-mono">{safeFilename(nameDraft || 'working curve')}.csv</span> — it goes to your Downloads folder. Excel can open it too.</span>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
                  <Button type="submit" disabled={!nameDraft.trim()}>Save</Button>
                </div>
              </form>
            )}
            {dlg.kind === 'confirm' && (<>
              <div id="dlg-title" className="text-lg font-semibold">{dlg.title}</div>
              <p className="text-sm text-muted-foreground">{dlg.body}</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" autoFocus onClick={() => setDlg(null)}>Cancel</Button>
                <Button variant="destructive" onClick={() => { const t = dlg.then; setDlg(null); t() }}>{dlg.ok}</Button>
              </div>
            </>)}
            {dlg.kind === 'unsaved' && (<>
              <div id="dlg-title" className="text-lg font-semibold">Save changes to “{title}”?</div>
              <p className="text-sm text-muted-foreground">Your changes will be lost if you don't save them.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
                <Button variant="outline" onClick={() => { const t = dlg.then; setDlg(null); setSavedSnap(snapshot()); setTimeout(t, 0) }}>Don't save</Button>
                <Button autoFocus onClick={async () => {
                  const t = dlg.then; setDlg(null)
                  if (native) { if (await writeTest(testName.trim())) setTimeout(t, 0); return }
                  setNameDraft(testName || ''); setDlg({ kind: 'name', after: t })
                }}>Save</Button>
              </div>
            </>)}
            {dlg.kind === 'message' && (<>
              <div id="dlg-title" className="text-lg font-semibold">{dlg.title}</div>
              <p className="text-sm text-muted-foreground">{dlg.body}</p>
              <div className="flex justify-end"><Button autoFocus onClick={() => setDlg(null)}>OK</Button></div>
            </>)}
          </div>
        </div>
      )}

      {imgUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { URL.revokeObjectURL(imgUrl); setImgUrl(null) }}>
          <div className="flex max-h-full max-w-4xl flex-col gap-3 overflow-auto rounded-xl border bg-card p-4 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm">This browser blocked copying the picture directly. <b>Right-click the image → Copy image</b> (on a phone, press and hold).</p>
              <Button size="icon" variant="ghost" aria-label="Close" onClick={() => { URL.revokeObjectURL(imgUrl); setImgUrl(null) }}><X /></Button>
            </div>
            <img src={imgUrl} alt="Working curve graph" className="w-full rounded-md border" />
          </div>
        </div>
      )}
    </TooltipProvider>
  )
}

