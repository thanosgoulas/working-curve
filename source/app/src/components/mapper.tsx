// "Choose what each column is": the user maps any pasted or opened table onto the app's data.
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowRight, CircleX, ClipboardPaste } from 'lucide-react'
import { Button, Textarea, cn } from './ui'
import { type Orientation, type Role, ROLE_LABEL, applyRoles, colName, guessRoles, isDataRow, orient, textToCells, type Mapped } from '../clip'

const ROLES: Role[] = ['time', 'thickness', 'irradiance', 'ignore']
const MAX_ROWS = 14

export function ColumnMapper({ initialText, source, onLoad, onCancel, canAddSeries }: {
  initialText: string
  source: string // e.g. "pasted data" or the file name
  /** the current series already has data: offer to load as a new series instead of replacing it */
  canAddSeries?: boolean
  onLoad: (m: Mapped, asNewSeries: boolean) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(initialText)
  const cells = useMemo(() => textToCells(text), [text])
  const [orientation, setOrientation] = useState<Orientation>('down')
  const [roles, setRoles] = useState<Role[]>([])
  // a new block → a new first guess
  useEffect(() => { if (!cells.length) return; const g = guessRoles(cells); setOrientation(g.orientation); setRoles(g.roles) }, [cells])
  const { grid, width } = useMemo(() => orient(cells, orientation), [cells, orientation])
  const r = useMemo<Role[]>(() => Array.from({ length: width }, (_, j) => roles[j] ?? 'ignore'), [roles, width])
  const result = useMemo(() => (cells.length ? applyRoles(cells, orientation, r) : null), [cells, orientation, r])
  const timeCol = Math.max(0, r.indexOf('time'))
  const setRole = (j: number, v: Role) => setRoles(rs => {
    const n = Array.from({ length: width }, (_, k) => rs[k] ?? 'ignore')
    if (v === 'time' || v === 'irradiance') n.forEach((x, k) => { if (x === v && k !== j) n[k] = v === 'time' ? 'ignore' : 'ignore' })
    n[j] = v; return n
  })
  const flip = (o: Orientation) => {
    if (o === orientation) return
    setOrientation(o)
    const w = orient(cells, o).width
    setRoles(Array.from({ length: w }, (_, j) => (j === 0 ? 'time' : 'thickness')))
  }
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (!text) ta.current?.focus() }, [text])

  const shown = grid.slice(0, MAX_ROWS)
  const tint: Record<Role, string> = {
    time: 'bg-primary/10 font-medium', thickness: '', irradiance: 'bg-warn/10', ignore: 'bg-muted/50 text-muted-foreground line-through decoration-muted-foreground/50',
  }

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {!cells.length ? (
        <>
          <p className="text-sm text-muted-foreground">Paste a block of cells from Excel, Origin, Word or a text file — any layout, with or without header rows. You then say what each column is.</p>
          <Textarea ref={ta} rows={8} value={text} onChange={e => setText(e.target.value)} aria-label="Data to load" placeholder={'Time (s)\tCD 1\tCD 2\tCD 3\n2\t74\t71\t76\n4\t127\t131\t129'} />
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Say what each column of the {source} is. The app has made a first guess; change any column that is wrong. Rows without a number in the time column (headers, units, comments) are skipped.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Exposure times run</span>
            <Button size="sm" variant={orientation === 'down' ? 'default' : 'outline'} aria-pressed={orientation === 'down'} onClick={() => flip('down')}><ArrowDown />down a column</Button>
            <Button size="sm" variant={orientation === 'across' ? 'default' : 'outline'} aria-pressed={orientation === 'across'} onClick={() => flip('across')}><ArrowRight />along a row</Button>
            {orientation === 'across' && <span className="text-xs text-muted-foreground">(shown turned round, one exposure time per row)</span>}
          </div>
          <div className="min-h-0 overflow-auto rounded-lg border">
            <table className="w-max min-w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th className="border-b bg-muted/60 px-2 py-1.5 text-left text-xs font-medium text-muted-foreground">Column</th>
                  {r.map((role, j) => (
                    <th key={j} className={cn('border-b border-l px-1.5 py-1.5 text-left', role === 'time' && 'bg-primary/10', role === 'irradiance' && 'bg-warn/10')}>
                      <div className="mb-1 text-xs font-medium text-muted-foreground">{colName(j)}</div>
                      <select aria-label={`Column ${colName(j)} is`} value={role} onChange={e => setRole(j, e.target.value as Role)}
                        className="h-8 w-full min-w-[9.5rem] rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                        {ROLES.map(x => <option key={x} value={x}>{ROLE_LABEL[x]}</option>)}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => {
                  const data = isDataRow(row, timeCol)
                  return (
                    <tr key={i} className={cn('border-b last:border-0', !data && 'bg-muted/40 italic')}>
                      <td className="px-2 py-1 text-xs text-muted-foreground whitespace-nowrap">{data ? `Row ${i + 1}` : 'label · skipped'}</td>
                      {r.map((role, j) => (
                        <td key={j} className={cn('border-l px-2 py-1 font-mono text-xs whitespace-nowrap', data ? tint[role] : 'text-muted-foreground')}>{row[j] ?? ''}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {grid.length > MAX_ROWS && <div className="border-t px-2 py-1 text-xs text-muted-foreground">… and {grid.length - MAX_ROWS} more row{grid.length - MAX_ROWS > 1 ? 's' : ''}</div>}
          </div>
          {result && (
            <div className="flex flex-col gap-1.5 text-sm" role="status" aria-live="polite">
              {result.summary && !result.problems.length && <div><span className="text-muted-foreground">Will load:</span> <b>{result.summary}</b>.</div>}
              {result.problems.map(p => <div key={p} className="flex items-start gap-1.5 text-poor"><CircleX className="mt-0.5 size-4 shrink-0" />{p}</div>)}
              {result.warnings.map(w => <div key={w} className="flex items-start gap-1.5 text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{w}</div>)}
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {!!cells.length && <Button variant="ghost" className="mr-auto" onClick={() => setText('')}><ClipboardPaste />Paste different data</Button>}
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        {canAddSeries && <Button variant="outline" disabled={!result || !!result.problems.length} onClick={() => result && onLoad(result, true)}>Add as a new series</Button>}
        <Button disabled={!result || !!result.problems.length} onClick={() => result && onLoad(result, false)}>{canAddSeries ? 'Replace this series' : 'Load into table'}</Button>
      </div>
    </div>
  )
}
