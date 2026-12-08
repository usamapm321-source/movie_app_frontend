import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Pencil, RotateCcw, Search, Trash2 } from 'lucide-react'
import { adminMoviesApi } from '@/api/admin'
import { invalidateMovieData, queryKeys, useAdminCategories, useFacets } from '@/hooks/queries'
import { boolParam, intParam, useQueryState } from '@/hooks/useQueryState'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader } from '@/layouts/AdminLayout'
import { Artwork } from '@/components/movies/Artwork'
import { BulkBar } from '@/components/admin/movies/BulkBar'
import { CategoryChips, MovieFlags } from '@/components/admin/movies/MovieBits'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Input, Select } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { Spinner } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/Toast'
import { errorMessage } from '@/lib/errors'
import { cn, formatDate, formatNumber, sourceLabel } from '@/lib/format'
import type { AdminMovie, AdminMovieQuery } from '@/types/admin'
import type { MovieSortField, SortOrder } from '@/types/movie'

const LIMIT = 25

const FILTER_DEFAULTS = {
  search: '',
  status: 'all',
  source: '',
  has_stream: '',
  featured: '',
  edited: '',
  category: '',
  uncategorized: '',
  genre: '',
  min_year: '',
  max_year: '',
  sort: '',
  order: '',
  page: '1',
}

const SORTS: Array<{ value: MovieSortField; label: string }> = [
  { value: 'scraped_at', label: 'Date added' },
  { value: 'updated_at', label: 'Last updated' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Year' },
  { value: 'rating', label: 'Rating' },
  { value: 'trending', label: 'Trending' },
  { value: 'popular', label: 'Popular' },
  { value: 'relevance', label: 'Best match' },
]

const UNCATEGORIZED = '__uncategorized'

export function MoviesPage() {
  useDocumentTitle('Movies')
  const toast = useToast()
  const qc = useQueryClient()
  const facets = useFacets()
  const categories = useAdminCategories()
  const [f, setF, resetFilters] = useQueryState(FILTER_DEFAULTS)

  // Search: typed text is debounced (300 ms) before it reaches the URL and the API
  const [searchInput, setSearchInput] = useState(f.search)
  const search = useDebouncedValue(searchInput.trim(), 300)
  useEffect(() => {
    if (search !== f.search) setF({ search })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])
  // Follow the URL when it changes from outside (back button, "Clear filters")
  const lastUrlSearch = useRef(f.search)
  useEffect(() => {
    if (f.search !== lastUrlSearch.current) {
      lastUrlSearch.current = f.search
      if (f.search !== searchInput.trim()) setSearchInput(f.search)
    }
  }, [f.search, searchInput])

  const query = useMemo<AdminMovieQuery>(() => {
    const q: AdminMovieQuery = {
      page: Math.max(1, intParam(f.page) ?? 1),
      limit: LIMIT,
      search: f.search || undefined,
      status: f.status === 'active' || f.status === 'inactive' ? f.status : undefined,
      source: f.source || undefined,
      has_stream: boolParam(f.has_stream),
      featured: boolParam(f.featured),
      edited: boolParam(f.edited),
      category: f.category || undefined,
      uncategorized: f.uncategorized === 'true' ? true : undefined,
      genre: f.genre || undefined,
      min_year: intParam(f.min_year),
      max_year: intParam(f.max_year),
      sort: (f.sort as MovieSortField) || (f.search ? 'relevance' : undefined),
      order: f.order === 'asc' || f.order === 'desc' ? (f.order as SortOrder) : undefined,
    }
    return q
  }, [f])

  const movies = useQuery({
    queryKey: queryKeys.adminMovies(query),
    queryFn: ({ signal }) => adminMoviesApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
  const data = movies.data

  // Selection survives paging but not a change of filters
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const filterKey = JSON.stringify({ ...query, page: undefined })
  useEffect(() => setSelected(new Set()), [filterKey])
  const pageIds = data?.movies.map((m) => m.tmdb_id) ?? []
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const someOnPage = pageIds.some((id) => selected.has(id))
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of pageIds) {
        if (allOnPage) next.delete(id)
        else next.add(id)
      }
      return next
    })

  const toggleActive = useMutation({
    mutationFn: (m: AdminMovie) => adminMoviesApi.setActive(m.tmdb_id, !m.is_active),
    onSuccess: (m) => {
      toast.success(`“${m.title}” is now ${m.is_active ? 'visible on the site' : 'hidden'}.`)
      qc.setQueryData(queryKeys.adminMovie(m.tmdb_id), m)
      invalidateMovieData(qc)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const [toDelete, setToDelete] = useState<AdminMovie | null>(null)
  const del = useMutation({
    mutationFn: (m: AdminMovie) => adminMoviesApi.remove(m.tmdb_id),
    onSuccess: (_d, m) => {
      toast.success(`“${m.title}” was deleted.`)
      setToDelete(null)
      qc.removeQueries({ queryKey: queryKeys.adminMovie(m.tmdb_id) })
      invalidateMovieData(qc)
    },
  })
  const hideInstead = () => {
    if (!toDelete) return
    if (toDelete.is_active) toggleActive.mutate(toDelete)
    setToDelete(null)
  }

  const categoryValue = f.uncategorized === 'true' ? UNCATEGORIZED : f.category
  const filtered = Object.entries(f).some(([k, v]) => k !== 'page' && v !== FILTER_DEFAULTS[k as keyof typeof FILTER_DEFAULTS])

  return (
    <>
      <PageHeader
        title="Movies"
        description={data ? `${formatNumber(data.total)} ${filtered ? 'matching' : ''} movies` : 'Search, edit, hide and organise the catalog.'}
      />

      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title or description"
              aria-label="Search movies"
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Sort by" value={f.sort} onChange={(e) => setF({ sort: e.target.value })} className="w-auto">
              <option value="">{f.search ? 'Sort: best match' : 'Sort: date added'}</option>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </Select>
            <Select aria-label="Order" value={f.order} onChange={(e) => setF({ order: e.target.value })} className="w-auto">
              <option value="">Descending</option>
              <option value="asc">Ascending</option>
            </Select>
            {filtered ? (
              <Button variant="ghost" size="sm" onClick={() => { setSearchInput(''); resetFilters() }} icon={<RotateCcw className="h-4 w-4" />}>
                Clear filters
              </Button>
            ) : null}
            {movies.isFetching && !movies.isPending ? <Spinner className="h-4 w-4 text-fg-muted" label="Updating" /> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select aria-label="Status" value={f.status} onChange={(e) => setF({ status: e.target.value })} className="w-auto">
            <option value="all">All statuses</option>
            <option value="active">Visible</option>
            <option value="inactive">Hidden</option>
          </Select>
          <Select aria-label="Source" value={f.source} onChange={(e) => setF({ source: e.target.value })} className="w-auto">
            <option value="">All sources</option>
            {(facets.data?.sources.map((s) => s.name) ?? ['flixkiss', 'fawesome']).map((s) => (
              <option key={s} value={s}>
                {sourceLabel(s)}
              </option>
            ))}
          </Select>
          <Select aria-label="Stream" value={f.has_stream} onChange={(e) => setF({ has_stream: e.target.value })} className="w-auto">
            <option value="">Any stream</option>
            <option value="true">Playable</option>
            <option value="false">No stream</option>
          </Select>
          <Select aria-label="Featured" value={f.featured} onChange={(e) => setF({ featured: e.target.value })} className="w-auto">
            <option value="">Featured: any</option>
            <option value="true">Featured</option>
            <option value="false">Not featured</option>
          </Select>
          <Select aria-label="Edited" value={f.edited} onChange={(e) => setF({ edited: e.target.value })} className="w-auto">
            <option value="">Edited: any</option>
            <option value="true">Edited by an admin</option>
            <option value="false">Not edited</option>
          </Select>
          <Select
            aria-label="Category"
            value={categoryValue}
            onChange={(e) =>
              e.target.value === UNCATEGORIZED ? setF({ uncategorized: 'true', category: '' }) : setF({ category: e.target.value, uncategorized: '' })
            }
            className="w-auto max-w-56"
          >
            <option value="">All categories</option>
            <option value={UNCATEGORIZED}>Uncategorized</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {[c.icon, c.name].filter(Boolean).join(' ')}
              </option>
            ))}
          </Select>
          <Select aria-label="Genre" value={f.genre} onChange={(e) => setF({ genre: e.target.value })} className="w-auto max-w-48">
            <option value="">All genres</option>
            {facets.data?.genres.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name}
              </option>
            ))}
            {f.genre && !facets.data?.genres.some((g) => g.name === f.genre) ? <option value={f.genre}>{f.genre}</option> : null}
          </Select>
          <div className="flex items-center gap-1.5">
            <Input
              aria-label="From year"
              inputMode="numeric"
              placeholder="From year"
              defaultValue={f.min_year}
              key={`min-${f.min_year}`}
              onBlur={(e) => setF({ min_year: /^\d{4}$/.test(e.target.value) ? e.target.value : '' })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-24"
            />
            <span className="text-fg-subtle">–</span>
            <Input
              aria-label="To year"
              inputMode="numeric"
              placeholder="To year"
              defaultValue={f.max_year}
              key={`max-${f.max_year}`}
              onBlur={(e) => setF({ max_year: /^\d{4}$/.test(e.target.value) ? e.target.value : '' })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-24"
            />
          </div>
        </div>
      </div>

      {selected.size ? <BulkBar ids={[...selected]} onClear={() => setSelected(new Set())} /> : null}

      {movies.isError ? (
        <ErrorState title="Could not load movies" error={movies.error} onRetry={() => movies.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-card border border-ink-700 bg-ink-900">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-ink-700 bg-ink-850 text-xs uppercase tracking-wider text-fg-subtle">
                <tr>
                  <th scope="col" className="w-10 py-3 pl-4 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all movies on this page"
                      className="h-4 w-4 cursor-pointer accent-brand-600"
                      checked={allOnPage}
                      ref={(el) => {
                        if (el) el.indeterminate = someOnPage && !allOnPage
                      }}
                      onChange={togglePage}
                      disabled={!pageIds.length}
                    />
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">Movie</th>
                  <th scope="col" className="px-3 py-3 font-medium">Flags</th>
                  <th scope="col" className="px-3 py-3 font-medium">Categories</th>
                  <th scope="col" className="px-3 py-3 font-medium">Updated</th>
                  <th scope="col" className="px-3 py-3 pr-4 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={cn('divide-y divide-ink-700', movies.isPlaceholderData && 'opacity-60')}>
                {movies.isPending || !data
                  ? Array.from({ length: 8 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={6} className="px-4 py-3">
                          <Skeleton className="h-12 w-full" />
                        </td>
                      </tr>
                    ))
                  : data.movies.map((m) => {
                      const editHref = `/admin/movies/${encodeURIComponent(m.tmdb_id)}`
                      const isSelected = selected.has(m.tmdb_id)
                      return (
                        <tr key={m.tmdb_id} className={cn('hover:bg-white/[0.02]', isSelected && 'bg-brand-500/[0.06]')}>
                          <td className="py-2.5 pl-4 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${m.title}`}
                              className="h-4 w-4 cursor-pointer accent-brand-600"
                              checked={isSelected}
                              onChange={() => toggleOne(m.tmdb_id)}
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-3">
                              <Artwork src={m.poster_url} alt="" title={m.title} className="h-14 w-10 shrink-0 rounded" />
                              <div className="min-w-0">
                                <Link to={editHref} className="block max-w-[20rem] truncate font-medium text-fg hover:text-white" title={m.title}>
                                  {m.title}
                                </Link>
                                <p className="text-xs text-fg-subtle">{[m.year, sourceLabel(m.source)].filter(Boolean).join(' · ')}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <MovieFlags movie={m} />
                          </td>
                          <td className="max-w-[16rem] px-3 py-2.5">
                            <CategoryChips labels={m.category_labels} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-fg-muted">{formatDate(m.updated_at)}</td>
                          <td className="px-3 py-2.5 pr-4">
                            <div className="flex justify-end gap-1">
                              <Link to={editHref} className="rounded-md p-2 text-fg-muted hover:bg-white/5 hover:text-fg" aria-label={`Edit ${m.title}`} title="Edit">
                                <Pencil className="h-4 w-4" />
                              </Link>
                              <button
                                type="button"
                                disabled={toggleActive.isPending && toggleActive.variables?.tmdb_id === m.tmdb_id}
                                onClick={() => toggleActive.mutate(m)}
                                className="rounded-md p-2 text-fg-muted hover:bg-white/5 hover:text-fg disabled:opacity-50"
                                aria-label={`${m.is_active ? 'Hide' : 'Show'} ${m.title}`}
                                title={m.is_active ? 'Hide from the site' : 'Show on the site'}
                              >
                                {m.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  del.reset()
                                  setToDelete(m)
                                }}
                                className="rounded-md p-2 text-fg-muted hover:bg-red-500/10 hover:text-red-300"
                                aria-label={`Delete ${m.title}`}
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
              </tbody>
            </table>
          </div>
          {data && data.movies.length === 0 ? (
            <div className="p-6">
              <EmptyState compact title="No movies match these filters" />
            </div>
          ) : null}
          {data && data.total > 0 ? (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-ink-700 px-4 py-3 sm:flex-row">
              <span className="text-sm text-fg-muted">
                {formatNumber((data.page - 1) * data.limit + 1)}–{formatNumber(Math.min(data.page * data.limit, data.total))} of {formatNumber(data.total)}
              </span>
              <Pagination page={data.page} totalPages={data.total_pages} onChange={(p) => setF({ page: String(p) })} />
            </div>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete movie?"
        description={
          <>
            <strong className="text-fg">{toDelete?.title}</strong> will be removed with its subtitles, subtitle jobs, category links and uploaded images.
            This cannot be undone. <strong className="text-fg">A crawler may add it again</strong>: to keep it off the site, hiding it is usually better.
            {toDelete?.is_active ? (
              <span className="mt-3 block">
                <Button size="sm" variant="secondary" onClick={hideInstead} icon={<EyeOff className="h-4 w-4" />}>
                  Hide it instead
                </Button>
              </span>
            ) : null}
          </>
        }
        confirmLabel="Delete movie"
        loading={del.isPending}
        error={del.isError ? errorMessage(del.error) : null}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete)}
      />
    </>
  )
}
