// Comparison of several exposure series: working curves on one plot, and Dp / Ec against what changes between them.
import { CartesianGrid, ComposedChart, ErrorBar, Label as RLabel, Line, ReferenceLine, Scatter, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartLegendRow } from './chart'
import { xRangeWithEc, type Marker } from '../figure'

export type CmpSeries = {
  key: number; name: string; color: string; marker: Marker
  pts: { x: number; y: number; sd: number; include: boolean }[]
  fit: { Dp: number; b: number; lnEc: number; lnEmin: number; lnEmax: number } | null
}

export function MarkerShape({ m, cx = 0, cy = 0, r = 5.5, color, stroke = 'var(--card)' }: { m: Marker; cx?: number; cy?: number; r?: number; color: string; stroke?: string }) {
  const open = m.endsWith('Open'), base = m.replace('Open', '')
  const fill = open ? 'var(--card)' : color, st = open ? color : stroke, sw = open ? 1.75 : 1.5
  const P = (pts: [number, number][]) => <path d={'M' + pts.map(([x, y]) => `${cx + x},${cy + y}`).join('L') + 'Z'} fill={fill} stroke={st} strokeWidth={sw} strokeLinejoin="round" />
  if (base === 'square') { const q = r * 0.9; return P([[-q, -q], [q, -q], [q, q], [-q, q]]) }
  if (base === 'triangle') { const q = r * 1.25; return P([[0, -q], [q * 0.95, q * 0.7], [-q * 0.95, q * 0.7]]) }
  if (base === 'triangleDown') { const q = r * 1.25; return P([[0, q], [q * 0.95, -q * 0.7], [-q * 0.95, -q * 0.7]]) }
  if (base === 'diamond') { const q = r * 1.3; return P([[0, -q], [q, 0], [0, q], [-q, 0]]) }
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={st} strokeWidth={sw} />
}
const swatch = (m: Marker, color: string) => <svg viewBox="-8 -8 16 16"><MarkerShape m={m} r={5} color={color} stroke="none" /></svg>

function nice(range: number, target: number) {
  const raw = range / target, p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * p).find(v => v >= raw)!
}
const ticksOf = (lo: number, hi: number, step: number) => { const o: number[] = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) o.push(+v.toFixed(10)); return o }

/** All ticked series as working curves on one plot */
export function CompareChart({ series }: { series: CmpSeries[] }) {
  const xs = series.flatMap(s => s.pts.map(p => p.x))
  if (!xs.length) return <p className="py-10 text-center text-sm text-muted-foreground">No data to compare yet.</p>
  const [lo, hi] = xRangeWithEc(xs, series.flatMap(s => (s.fit && s.fit.Dp > 0 ? [s.fit.lnEc] : [])))
  const yTop = Math.max(1, ...series.flatMap(s => s.pts.map(p => p.y + (Number.isFinite(p.sd) ? p.sd : 0))))
  const yStep = nice(yTop, 5), yMax = Math.ceil((yTop * 1.04) / yStep) * yStep
  const xStep = nice(hi - lo, 7)
  return (
    <div>
      <ChartContainer config={{}} className="h-[320px] w-full">
        <ComposedChart margin={{ top: 10, right: 14, bottom: 30, left: 10 }}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
          <XAxis type="number" dataKey="x" domain={[lo, hi]} ticks={ticksOf(lo, hi, xStep)} allowDataOverflow axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 13 }}>
            <RLabel value="ln E  (mJ·cm⁻²)" position="bottom" offset={14} fill="var(--foreground)" fontSize={16} fontWeight={500} />
          </XAxis>
          <YAxis type="number" dataKey="y" domain={[0, yMax]} ticks={ticksOf(0, yMax, yStep)} allowDataOverflow axisLine={false} tickLine={false} tickMargin={8} tick={{ fontSize: 13 }} width={58}>
            <RLabel content={(props: { viewBox?: unknown }) => {
              const vb = (props.viewBox ?? {}) as { x?: number; y?: number; height?: number }
              const cx = (vb.x ?? 0) + 6, cy = (vb.y ?? 0) + (vb.height ?? 0) / 2
              return <text x={cx} y={cy} transform={`rotate(-90, ${cx}, ${cy})`} textAnchor="middle" dominantBaseline="middle" fill="var(--foreground)" fontSize={16} fontWeight={500}>
                Curing Depth, C<tspan dy={4} fontSize={12}>D</tspan><tspan dy={-4}> (µm)</tspan></text>
            }} />
          </YAxis>
          <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
          {series.map(s => {
            if (!s.fit) return null
            const f = s.fit, yv = (x: number) => f.Dp * x + f.b
            const a = Math.max(lo, f.lnEmin), b = Math.min(hi, f.lnEmax), e = Math.max(lo, f.lnEc)
            return [
              e < a && <Line key={`d${s.key}`} data={[{ x: e, y: yv(e) }, { x: a, y: yv(a) }]} dataKey="y" type="linear" stroke={s.color} strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} legendType="none" />,
              <Line key={`f${s.key}`} data={[{ x: a, y: yv(a) }, { x: b, y: yv(b) }]} dataKey="y" type="linear" stroke={s.color} strokeWidth={2.25} dot={false} activeDot={false} isAnimationActive={false} legendType="none" />,
            ]
          })}
          {series.map(s => (
            <Scatter key={`p${s.key}`} name={s.name} data={s.pts.filter(p => p.include).map(p => ({ ...p, err: Number.isFinite(p.sd) ? p.sd : 0 }))} isAnimationActive={false}
              shape={(pp: { cx?: number; cy?: number }) => <MarkerShape m={s.marker} cx={pp.cx} cy={pp.cy} color={s.color} />}>
              <ErrorBar dataKey="err" direction="y" width={12} stroke={s.color} strokeWidth={1.5} />
            </Scatter>
          ))}
          {series.map(s => s.pts.some(p => !p.include) && (
            <Scatter key={`x${s.key}`} data={s.pts.filter(p => !p.include)} isAnimationActive={false}
              shape={(pp: { cx?: number; cy?: number }) => <MarkerShape m={(s.marker.endsWith('Open') ? s.marker : s.marker + 'Open') as Marker} cx={pp.cx} cy={pp.cy} r={4.5} color="var(--muted-foreground)" />} />
          ))}
        </ComposedChart>
      </ChartContainer>
      <ChartLegendRow items={[...series.map(s => ({ key: String(s.key), label: s.name, swatch: swatch(s.marker, s.color) })),
        { key: 'fit', label: 'Lines: fits (dashed = extrapolated to Ec); open grey: left out', swatch: <svg viewBox="0 0 16 12" className="!w-4"><line x1="0" y1="6" x2="16" y2="6" stroke="var(--muted-foreground)" strokeWidth="2" /></svg> }]} />
    </div>
  )
}

/** One property (Dp or Ec) against the value that changes between series */
export function TrendChart({ title, unit, xLabel, pts }: {
  title: React.ReactNode; unit: string; xLabel: string
  pts: { x: number; y: number; lo: number; hi: number; color: string; marker: Marker; name: string }[]
}) {
  const sorted = [...pts].sort((a, b) => a.x - b.x)
  const xs = sorted.map(p => p.x), ys = sorted.flatMap(p => [p.lo, p.hi, p.y]).filter(Number.isFinite)
  const xr = Math.max(...xs) - Math.min(...xs) || Math.abs(xs[0]) || 1
  const xStep = nice(xr * 1.2, 5)
  const xlo = Math.max(Math.min(...xs) >= 0 ? 0 : -Infinity, Math.floor((Math.min(...xs) - xr * 0.1) / xStep) * xStep), xhi = Math.ceil((Math.max(...xs) + xr * 0.1) / xStep) * xStep
  const yTop = Math.max(...ys), yStep = nice(yTop, 4), yMax = Math.ceil((yTop * 1.08) / yStep) * yStep
  const data = sorted.map(p => ({ x: p.x, y: p.y, err: [Math.max(0, p.y - p.lo), Math.max(0, p.hi - p.y)] as [number, number], p }))
  return (
    <div className="rounded-lg border px-3 py-2">
      <div className="text-sm font-medium">{title}</div>
      <ChartContainer config={{}} className="h-[150px] w-full">
        <ComposedChart margin={{ top: 4, right: 12, bottom: 22, left: 4 }}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
          <XAxis type="number" dataKey="x" domain={[xlo, xhi]} ticks={ticksOf(xlo, xhi, xStep)} tickFormatter={(v: number) => String(+v.toPrecision(3))} axisLine={false} tickLine={false} tickMargin={6} tick={{ fontSize: 12 }}>
            <RLabel value={xLabel} position="bottom" offset={10} fill="var(--foreground)" fontSize={13} />
          </XAxis>
          <YAxis type="number" dataKey="y" domain={[0, yMax]} ticks={ticksOf(0, yMax, yStep)} axisLine={false} tickLine={false} tickMargin={6} tick={{ fontSize: 12 }} width={52}
            label={{ value: unit, angle: -90, position: 'insideLeft', fill: 'var(--muted-foreground)', fontSize: 12, style: { textAnchor: 'middle' } }} />
          <Line data={data} dataKey="y" type="linear" stroke="var(--muted-foreground)" strokeWidth={1.25} strokeDasharray="3 3" dot={false} activeDot={false} isAnimationActive={false} legendType="none" />
          <Scatter data={data} isAnimationActive={false} shape={(pp: { cx?: number; cy?: number; payload?: { p: { color: string; marker: Marker } } }) => <MarkerShape m={pp.payload!.p.marker} cx={pp.cx} cy={pp.cy} color={pp.payload!.p.color} />}>
            <ErrorBar dataKey="err" direction="y" width={10} stroke="var(--muted-foreground)" strokeWidth={1.5} />
          </Scatter>
        </ComposedChart>
      </ChartContainer>
    </div>
  )
}
