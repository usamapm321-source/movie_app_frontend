import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn, formatNumber } from '@/lib/format'
import type { CountByKey } from '@/types/admin'

type Tone = 'default' | 'ok' | 'warn' | 'danger'

interface StatCardProps {
  label: string
  value: number | string
  hint?: ReactNode
  icon?: ReactNode
  tone?: Tone
  /** Makes the whole tile a link (e.g. to the movie list with a filter). */
  to?: string
}

export function StatCard({ label, value, hint, icon, tone = 'default', to }: StatCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">{label}</p>
        {icon ? (
          <span className={cn('text-fg-subtle', tone === 'ok' && 'text-ok', tone === 'warn' && 'text-warn', tone === 'danger' && 'text-danger')}>{icon}</span>
        ) : null}
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-white">{typeof value === 'number' ? formatNumber(value) : value}</p>
      {hint || to ? (
        <p className="mt-1 flex items-center justify-between gap-2 text-xs text-fg-subtle">
          <span>{hint}</span>
          {to ? <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /> : null}
        </p>
      ) : null}
    </>
  )
  const classes = 'rounded-card border border-ink-700 bg-ink-900 p-5'
  if (!to) return <div className={classes}>{body}</div>
  return (
    <Link
      to={to}
      className={cn(
        classes,
        'group block transition-colors hover:border-ink-500 hover:bg-ink-850 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400',
      )}
    >
      {body}
    </Link>
  )
}

/** Labelled horizontal bars; every bar shows its exact count. */
export function BarList({ items, label = (k: string) => k, total, empty = 'No data yet.' }: { items: CountByKey[]; label?: (key: string) => string; total?: number; empty?: string }) {
  if (!items.length) return <p className="text-sm text-fg-subtle">{empty}</p>
  const max = total ?? Math.max(...items.map((i) => i.count))
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-fg">{label(i.key)}</span>
            <span className="tabular-nums text-fg-muted">{formatNumber(i.count)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-ink-700" aria-hidden="true">
            <div className="h-1.5 rounded-full bg-brand-500/80" style={{ width: `${max ? Math.max(2, (i.count / max) * 100) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
