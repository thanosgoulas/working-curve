import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import * as LabelPrimitive from '@radix-ui/react-label'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...i: ClassValue[]) { return twMerge(clsx(i)) }

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer',
  { variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        outline: 'border bg-background hover:bg-muted',
        ghost: 'hover:bg-muted',
        destructive: 'bg-poor text-white shadow-xs hover:bg-poor/90',
      },
      size: { default: 'h-9 px-4 py-2', sm: 'h-8 rounded-md px-3 text-xs', icon: 'h-8 w-8' },
    }, defaultVariants: { variant: 'default', size: 'default' } })
export function Button({ className, variant, size, asChild, ...p }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const C = asChild ? Slot : 'button'
  return <C className={cn(buttonVariants({ variant, size }), className)} {...p} />
}
export function Input({ className, ...p }: React.ComponentProps<'input'>) {
  return <input className={cn('flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-poor', className)} {...p} />
}
export function Textarea({ className, ...p }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn('flex min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-sm font-mono shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)} {...p} />
}
export function Label({ className, ...p }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn('text-sm font-medium leading-none', className)} {...p} />
}
export function Card({ className, ...p }: React.ComponentProps<'div'>) { return <div className={cn('rounded-xl border bg-card shadow-sm', className)} {...p} /> }
export function CardHeader({ className, ...p }: React.ComponentProps<'div'>) { return <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...p} /> }
export function CardTitle({ className, ...p }: React.ComponentProps<'div'>) { return <div className={cn('font-semibold leading-none', className)} {...p} /> }
export function CardDescription({ className, ...p }: React.ComponentProps<'div'>) { return <div className={cn('text-sm text-muted-foreground', className)} {...p} /> }
export function CardContent({ className, ...p }: React.ComponentProps<'div'>) { return <div className={cn('p-5 pt-0', className)} {...p} /> }
const badgeVariants = cva('inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium', {
  variants: { variant: {
    good: 'border-transparent bg-good/15 text-good',
    warn: 'border-transparent bg-warn/15 text-warn',
    poor: 'border-transparent bg-poor/15 text-poor',
    outline: 'text-muted-foreground',
  } }, defaultVariants: { variant: 'outline' } })
export function Badge({ className, variant, ...p }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...p} />
}
export function Separator({ className }: { className?: string }) { return <div className={cn('h-px w-full bg-border', className)} /> }
export function Table({ className, ...p }: React.ComponentProps<'table'>) {
  return <div className="relative w-full overflow-x-auto"><table className={cn('w-full caption-bottom text-sm', className)} {...p} /></div>
}
export const TableHeader = (p: React.ComponentProps<'thead'>) => <thead className="[&_tr]:border-b" {...p} />
export const TableBody = (p: React.ComponentProps<'tbody'>) => <tbody className="[&_tr:last-child]:border-0" {...p} />
export function TableRow({ className, ...p }: React.ComponentProps<'tr'>) { return <tr className={cn('border-b transition-colors', className)} {...p} /> }
export function TableHead({ className, ...p }: React.ComponentProps<'th'>) { return <th className={cn('h-9 px-2 text-left align-middle text-xs font-medium text-muted-foreground whitespace-nowrap', className)} {...p} /> }
export function TableCell({ className, ...p }: React.ComponentProps<'td'>) { return <td className={cn('p-2 align-middle', className)} {...p} /> }
export const TooltipProvider = TooltipPrimitive.Provider
export function Tip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return <TooltipPrimitive.Root delayDuration={150}>
    <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
    <TooltipPrimitive.Portal><TooltipPrimitive.Content sideOffset={4} className="z-50 max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background">{content}</TooltipPrimitive.Content></TooltipPrimitive.Portal>
  </TooltipPrimitive.Root>
}

/** A centred pop-up window (shadcn Dialog look). Escape or the × closes it. */
export function Modal({ title, description, onClose, size = 'md', children, labelId }: {
  title: React.ReactNode; description?: React.ReactNode; onClose: () => void; size?: 'md' | 'lg' | 'xl'; children: React.ReactNode; labelId: string
}) {
  const w = size === 'xl' ? 'max-w-5xl' : size === 'lg' ? 'max-w-3xl' : 'max-w-md'
  const box = React.useRef<HTMLDivElement>(null)
  const close = React.useRef(onClose); close.current = onClose
  React.useEffect(() => {
    // Escape closes the window wherever the focus is; focus moves into the window and returns afterwards
    const before = document.activeElement as HTMLElement | null
    const first = box.current?.querySelector<HTMLElement>('input:not([type=hidden]),textarea,select,button[role=radio][aria-checked=true],button:not([aria-label=Close])')
    ;(first ?? box.current)?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close.current() } }
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); before?.focus?.() }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" data-slot="dialog-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelId} className={cn('flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl border bg-card shadow-xl outline-none', w)}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="flex flex-col gap-1">
            <h2 id={labelId} className="text-lg font-semibold leading-tight">{title}</h2>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="min-h-0 overflow-auto px-5 py-4" autoFocus>{children}</div>
      </div>
    </div>
  )
}

/** Tick box with its label (larger click target). */
export function Check({ checked, onChange, children, className }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2 rounded-md py-1 text-sm', className)}>
      <input type="checkbox" className="size-4 shrink-0 accent-[var(--primary)]" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

/** Segmented choice (a row of joined buttons, one selected). */
export function Segmented<T extends string | number>({ value, options, onChange, label, className }: {
  value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string; className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex w-full rounded-lg border bg-muted/50 p-0.5', className)}>
      {options.map(o => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('flex-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            value === o.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Text the user can rename: double-click it (or click the pencil) to edit; Enter or clicking away keeps it, Escape cancels. */
export function EditableText({ value, onChange, placeholder, label, className, inputClassName }: {
  value: string; onChange: (v: string) => void; placeholder?: string; label: string; className?: string; inputClassName?: string
}) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(value)
  const start = () => { setDraft(value); setEditing(true) }
  if (editing) return (
    <input autoFocus aria-label={label} value={draft} placeholder={placeholder} onChange={e => setDraft(e.target.value)}
      onFocus={e => e.target.select()}
      onBlur={() => { onChange(draft.trim()); setEditing(false) }}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onChange(draft.trim()); setEditing(false) } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditing(false) } }}
      className={cn('min-w-0 rounded-md border border-input bg-background px-1.5 py-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', inputClassName)} />
  )
  return (
    <span className={cn('group/et inline-flex min-w-0 cursor-text items-center gap-1', className)} onDoubleClick={start} title="Double-click to rename">
      <span className={cn('truncate', !value && 'italic text-muted-foreground')}>{value || placeholder}</span>
      <button type="button" aria-label={`Rename: ${label}`} onClick={start} className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/et:opacity-100">
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
      </button>
    </span>
  )
}
