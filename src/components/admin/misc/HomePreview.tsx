import { Link } from 'react-router-dom'
import { Pencil, Star } from 'lucide-react'
import { Artwork } from '@/components/movies/Artwork'
import { Badge } from '@/components/ui/Feedback'
import { cn, formatRating } from '@/lib/format'
import type { HomeRow, Movie } from '@/types/movie'

const editHref = (m: Pick<Movie, 'tmdb_id'>) => `/admin/movies/${encodeURIComponent(m.tmdb_id)}`

/** The featured banner as a strip of wide cards, in banner order. */
export function FeaturedStrip({ movies }: { movies: Movie[] }) {
  if (!movies.length) return <p className="text-sm text-fg-subtle">No featured movies: the banner is empty.</p>
  return (
    <ol className="scrollbar-thin grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2">
      {movies.map((m, i) => {
        const art = m.backdrop_url || m.poster_url
        return (
          <li key={m.tmdb_id}>
            <Link to={editHref(m)} className="group relative block aspect-video overflow-hidden rounded-card ring-1 ring-white/10 hover:ring-white/30" aria-label={`Edit ${m.title} (banner slide ${i + 1})`}>
              {art ? (
                <img src={art} alt="" className={cn('absolute inset-0 h-full w-full object-cover', !m.backdrop_url && 'scale-110 blur-sm')} />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-ink-700 to-ink-900" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute left-2 top-2 flex gap-1">
                <Badge tone="neutral" className="bg-black/60">#{i + 1}</Badge>
                {m.is_featured ? (
                  <Badge tone="warn" className="bg-black/60">
                    <Star className="h-3 w-3" aria-hidden="true" /> Featured
                  </Badge>
                ) : null}
                {!m.backdrop_url ? <Badge tone="danger" className="bg-black/60">No backdrop</Badge> : null}
              </div>
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                <p className="truncate font-semibold text-white">{m.title}</p>
                <Pencil className="h-4 w-4 shrink-0 text-white/70 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              </div>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

function PreviewCard({ movie }: { movie: Movie }) {
  const rating = formatRating(movie.rating)
  return (
    <Link to={editHref(movie)} className="group flex w-32 shrink-0 flex-col gap-1.5 sm:w-36" title={`Edit ${movie.title}`}>
      <Artwork src={movie.poster_url} alt={`${movie.title} poster`} title={movie.title} className="aspect-[2/3] w-full rounded-lg ring-1 ring-white/5 group-hover:ring-white/30" />
      <span className="truncate text-xs font-medium text-fg group-hover:text-white">{movie.title}</span>
      <span className="text-[11px] text-fg-subtle">{[movie.year, rating ? `★ ${rating}` : null].filter(Boolean).join(' · ')}</span>
    </Link>
  )
}

/** One home row: the heading (linking to the category's admin page on category rows) and its cards. */
export function PreviewRow({ row }: { row: HomeRow }) {
  const cat = row.type === 'category' ? row.category : null
  return (
    <section aria-label={row.title} className="rounded-card border border-ink-700 bg-ink-900 p-4" style={cat?.color ? { borderLeftColor: cat.color, borderLeftWidth: 3 } : undefined}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-fg">
          {cat ? (
            <Link to={`/admin/categories/${cat.id}`} className="inline-flex items-center gap-1.5 hover:text-white hover:underline">
              {cat.icon ? <span aria-hidden="true">{cat.icon}</span> : null}
              {row.title}
            </Link>
          ) : (
            row.title
          )}
        </h2>
        <Badge tone={cat ? 'brand' : 'neutral'}>{cat ? 'Category' : row.type === 'ranked' || !row.type ? 'Ranked' : row.type}</Badge>
        <span className="text-xs text-fg-subtle">{row.movies.length} movies</span>
        {row.href ? (
          <a href={row.href} target="_blank" rel="noreferrer" className="ml-auto text-xs text-fg-muted hover:text-fg">
            See all on site
          </a>
        ) : null}
      </div>
      <div className="scrollbar-thin flex gap-3 overflow-x-auto pb-2">
        {row.movies.map((m) => (
          <PreviewCard key={m.tmdb_id} movie={m} />
        ))}
      </div>
    </section>
  )
}
