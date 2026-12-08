import { useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { ApiError } from '@/api/client'
import { useCategoryPage } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { MovieGrid, MovieGridSkeleton } from '@/components/movies/MovieGrid'
import { tint } from '@/components/movies/categoryStyle'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Pagination } from '@/components/ui/Pagination'
import { Select } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { formatNumber } from '@/lib/format'
import type { CategorySortField, PublicCategory, SortOrder } from '@/types/movie'

const PAGE_SIZE = 24
const DEFAULT_SORT: CategorySortField = 'trending'

const SORTS: Array<{ value: CategorySortField; label: string; order: SortOrder }> = [
  { value: 'trending', label: 'Trending', order: 'desc' },
  { value: 'popular', label: 'Popular', order: 'desc' },
  { value: 'scraped_at', label: 'Recently added', order: 'desc' },
  { value: 'title', label: 'Title', order: 'asc' },
  { value: 'year', label: 'Year', order: 'desc' },
  { value: 'rating', label: 'Rating', order: 'desc' },
]

function CategoryHeader({ category, total }: { category: PublicCategory; total: number }) {
  return (
    <header className="relative isolate overflow-hidden px-4 pb-8 pt-28 sm:px-8 lg:px-12">
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {category.image_url ? (
          <>
            <img src={category.image_url} alt="" className="h-full w-full object-cover opacity-45" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/70 to-ink-950/30" />
          </>
        ) : (
          <div
            className="h-full w-full"
            style={{ background: `linear-gradient(135deg, ${tint(category.color, 0.35, 'rgba(255,255,255,0.06)')} 0%, transparent 70%)` }}
          />
        )}
      </div>
      <div className="flex items-end gap-4">
        {category.icon ? (
          <span
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-4xl ring-1 ring-white/10 sm:h-20 sm:w-20 sm:text-5xl"
            style={{ backgroundColor: tint(category.color, 0.22) }}
            aria-hidden="true"
          >
            {category.icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{category.name}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {formatNumber(total)} {total === 1 ? 'movie' : 'movies'}
          </p>
        </div>
      </div>
      {category.description ? <p className="mt-4 max-w-3xl text-base leading-relaxed text-fg/85">{category.description}</p> : null}
    </header>
  )
}

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>()
  const [params, setParams] = useSearchParams()
  const sortKey = params.get('sort') as CategorySortField | null
  const sort = SORTS.find((s) => s.value === sortKey) ?? SORTS[0]
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  const query = useCategoryPage(slug, { page, limit: PAGE_SIZE, sort: sort.value, order: sort.order })
  const data = query.data
  useDocumentTitle(data?.category.name ?? 'Category')

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [page])

  const update = (patch: { sort?: string; page?: number }) => {
    const next = new URLSearchParams(params)
    if (patch.sort !== undefined) {
      if (patch.sort && patch.sort !== DEFAULT_SORT) next.set('sort', patch.sort)
      else next.delete('sort')
      next.delete('page') // a new order starts from the first page
    }
    if (patch.page !== undefined) {
      if (patch.page > 1) next.set('page', String(patch.page))
      else next.delete('page')
    }
    setParams(next)
  }

  if (query.isError && !data) {
    const notFound = query.error instanceof ApiError && query.error.status === 404
    return (
      <div className="mx-auto max-w-3xl px-4 pt-28 sm:px-8">
        {notFound ? (
          <EmptyState
            title="Category not found"
            description="It may have been renamed or removed."
            action={
              <ButtonLink to="/" variant="secondary" size="sm" icon={<ArrowLeft className="h-4 w-4" />}>
                Back to home
              </ButtonLink>
            }
          />
        ) : (
          <ErrorState title="Could not load this category" error={query.error} onRetry={() => query.refetch()} />
        )}
      </div>
    )
  }

  return (
    <div className="pb-8">
      {data ? (
        <CategoryHeader category={data.category} total={data.total} />
      ) : (
        <div className="space-y-3 px-4 pb-8 pt-28 sm:px-8 lg:px-12" aria-hidden="true">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-4 w-32" />
        </div>
      )}

      <div className="px-4 sm:px-8 lg:px-12">
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <Link to="/categories" className="text-sm text-fg-muted hover:text-fg">
            All categories
          </Link>
          {query.isFetching && !query.isPending ? <Spinner className="h-3.5 w-3.5" label="Updating results" /> : null}
          <Select aria-label="Sort by" value={sort.value} onChange={(e) => update({ sort: e.target.value })} className="ml-auto w-auto min-w-40">
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>

        {query.isPending || !data ? (
          <MovieGridSkeleton count={18} />
        ) : data.movies.length === 0 ? (
          <EmptyState title="Nothing to watch here yet" description="Movies appear in this category once they can be played." />
        ) : (
          <div className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
            <MovieGrid movies={data.movies} />
            <Pagination className="mt-12" page={data.page} totalPages={data.total_pages} onChange={(p) => update({ page: p })} />
          </div>
        )}
      </div>
    </div>
  )
}
