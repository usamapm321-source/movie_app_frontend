import { Badge } from '@/components/ui/Feedback'
import { cn, hasStream } from '@/lib/format'
import type { CategoryLabel } from '@/types/movie'
import type { AdminMovie } from '@/types/admin'

/** A browse-category chip: colour dot, icon and name. Readable whatever the category colour is. */
export function CategoryChip({ label, className, muted }: { label: Pick<CategoryLabel, 'name' | 'icon' | 'color'>; className?: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/8 px-2 py-0.5 text-xs text-fg ring-1 ring-inset ring-white/10',
        muted && 'opacity-60',
        className,
      )}
    >
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: label.color || 'var(--color-fg-subtle, #888)' }} aria-hidden="true" />
      {label.icon ? <span aria-hidden="true">{label.icon}</span> : null}
      <span className="truncate">{label.name}</span>
    </span>
  )
}

export function CategoryChips({ labels, max = 3 }: { labels: CategoryLabel[] | undefined; max?: number }) {
  const list = labels ?? []
  if (!list.length) return <span className="text-xs text-fg-subtle">—</span>
  const shown = list.slice(0, max)
  return (
    <div className="flex flex-wrap gap-1" aria-label={`Categories: ${list.map((l) => l.name).join(', ')}`}>
      {shown.map((l) => (
        <CategoryChip key={l.id} label={l} />
      ))}
      {list.length > max ? (
        <span className="text-xs text-fg-subtle" title={list.slice(max).map((l) => l.name).join(', ')}>
          +{list.length - max}
        </span>
      ) : null}
    </div>
  )
}

/** Hidden / Featured / Edited / No stream. */
export function MovieFlags({ movie }: { movie: Pick<AdminMovie, 'is_active' | 'is_featured' | 'edited_fields' | 'm3u8_url' | 'stream_ok'> }) {
  const flags = [
    !movie.is_active && <Badge key="hidden" tone="warn">Hidden</Badge>,
    movie.is_featured && <Badge key="featured" tone="brand">Featured</Badge>,
    movie.edited_fields?.length > 0 && (
      <Badge key="edited" tone="info">
        <span title={`Edited: ${movie.edited_fields.join(', ')}`}>Edited</span>
      </Badge>
    ),
    !hasStream(movie) && <Badge key="nostream" tone="danger">No stream</Badge>,
  ].filter(Boolean)
  return flags.length ? <div className="flex flex-wrap gap-1">{flags}</div> : null
}

export function streamStatus(movie: Pick<AdminMovie, 'm3u8_url' | 'stream_ok'>): { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' } {
  if (!movie.m3u8_url?.trim()) return { label: 'No stream', tone: 'danger' }
  if (movie.stream_ok === false) return { label: 'Broken', tone: 'danger' }
  if (movie.stream_ok === true) return { label: 'Working', tone: 'ok' }
  return { label: 'Not checked yet', tone: 'neutral' }
}
