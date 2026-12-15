// shadcn/ui chart primitives (ChartContainer, ChartStyle, ChartTooltip, tooltip card), following the shadcn source pattern.
import * as React from 'react'
import * as RechartsPrimitive from 'recharts'
import { cn } from './ui'

export type ChartConfig = Record<string, { label?: React.ReactNode; color?: string }>

type ChartContextProps = { config: ChartConfig }
const ChartContext = React.createContext<ChartContextProps | null>(null)
export function useChart() {
  const c = React.useContext(ChartContext)
  if (!c) throw new Error('useChart must be used within a <ChartContainer />')
  return c
}

export function ChartContainer({ id, className, children, config, ...props }: React.ComponentProps<'div'> & {
  config: ChartConfig
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>['children']
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id || uniqueId.replace(/:/g, '')}`
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-surface]:outline-hidden",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

export function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const entries = Object.entries(config).filter(([, c]) => c.color)
  if (!entries.length) return null
  return <style dangerouslySetInnerHTML={{ __html: `[data-chart=${id}] {\n${entries.map(([k, c]) => `  --color-${k}: ${c.color};`).join('\n')}\n}` }} />
}

export const ChartTooltip = RechartsPrimitive.Tooltip

/** shadcn tooltip card: optional title, then rows of [indicator] label ........ value */
export function ChartTooltipCard({ title, rows, footer }: {
  title?: React.ReactNode
  rows: { key: string; label: React.ReactNode; value: React.ReactNode; color?: string; indicator?: 'dot' | 'line' | 'none' }[]
  footer?: React.ReactNode
}) {
  return (
    <div className="grid min-w-[10rem] items-start gap-1.5 rounded-lg border border-border/50 bg-card px-2.5 py-1.5 text-xs shadow-xl">
      {title && <div className="font-medium">{title}</div>}
      <div className="grid gap-1.5">
        {rows.map(r => (
          <div key={r.key} className="flex w-full items-center gap-2">
            {r.indicator !== 'none' && (
              <div className={cn('shrink-0 rounded-[2px]', r.indicator === 'line' ? 'h-2.5 w-1' : 'size-2.5')} style={{ background: r.color ?? 'var(--muted-foreground)' }} />
            )}
            <div className="flex flex-1 items-center justify-between gap-4 leading-none">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-mono font-medium tabular-nums text-foreground">{r.value}</span>
            </div>
          </div>
        ))}
      </div>
      {footer && <div className="text-muted-foreground">{footer}</div>}
    </div>
  )
}

/** shadcn-style legend row */
export function ChartLegendRow({ items, className }: { items: { key: string; label: React.ReactNode; swatch: React.ReactNode }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-3 text-xs', className)}>
      {items.map(i => (
        <div key={i.key} className="flex items-center gap-1.5 text-muted-foreground [&>svg]:size-3">
          {i.swatch}
          <span>{i.label}</span>
        </div>
      ))}
    </div>
  )
}
