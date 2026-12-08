import { cn } from '@/lib/format'
import type { CategoryLabel } from '@/types/movie'

/** The category's emoji on a tint of its colour (a dot when it has no icon). */
export function CategoryIcon({ category, className }: { category: Pick<CategoryLabel, 'icon' | 'color' | 'name'>; className?: string }) {
  return (
    <span
      className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl ring-1 ring-inset ring-white/10', className)}
      style={{ backgroundColor: category.color ? `${category.color}33` : 'rgba(255,255,255,0.05)' }}
      aria-hidden="true"
    >
      {category.icon || <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: category.color || '#71717a' }} />}
    </span>
  )
}
