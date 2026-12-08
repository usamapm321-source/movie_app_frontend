import { Link } from 'react-router-dom'
import { cn } from '@/lib/format'
import type { CategoryLabel } from '@/types/movie'
import { categoryHref, hexToRgb, tint } from './categoryStyle'

/** A browse category as a chip linking to its page, tinted with the category colour. */
export function CategoryChip({ category, className }: { category: Pick<CategoryLabel, 'slug' | 'name' | 'icon' | 'color'>; className?: string }) {
  const coloured = Boolean(hexToRgb(category.color))
  return (
    <Link
      to={categoryHref(category.slug)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors hover:brightness-125',
        coloured ? 'text-fg' : 'border-white/10 text-fg hover:border-white/30 hover:bg-white/5',
        className,
      )}
      style={coloured ? { backgroundColor: tint(category.color, 0.14), borderColor: tint(category.color, 0.45) } : undefined}
    >
      {category.icon ? <span aria-hidden="true">{category.icon}</span> : null}
      {category.name}
    </Link>
  )
}
