import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { adminCategoriesApi, adminMoviesApi } from '@/api/admin'
import { invalidateCategoryData, invalidateMovieData, queryKeys } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { intParam, useQueryState } from '@/hooks/useQueryState'
import { PageHeader, Panel } from '@/layouts/AdminLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Badge, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { CategoryFormDialog } from '@/components/admin/categories/CategoryFormDialog'
import { CategoryIcon } from '@/components/admin/categories/CategoryIcon'
import { describeRules } from '@/components/admin/categories/rules'
import { errorMessage } from '@/lib/errors'
import { cn, formatNumber } from '@/lib/format'
import type { AdminCategoryMovie, CategoryMembersUpdate } from '@/types/admin'

type Tab = 'movies' | 'excluded'

const TAB_DEFAULTS = { tab: 'movies', search: '', page: '1' }

function linkLabel(source: AdminCategoryMovie['source']): { text: string; tone: 'neutral' | 'brand' | 'warn' } {
  if (source === 'manual') return { text: 'Manual', tone: 'brand' }
  if (source === 'excluded') return { text: 'Excluded', tone: 'warn' }
  return { text: 'Auto', tone: 'neutral' }
}

/** Category membership detail page: edit metadata/rules, inspect/remove/restore members, and add movies. */
export function CategoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const categoryId = Number(id)
  const validId = Number.isInteger(categoryId) && categoryId > 0
  const qc = useQueryClient()
  const toast = useToast()

  const [qs, setQs] = useQueryState(TAB_DEFAULTS)
  const tab: Tab = qs.tab === 'excluded' ? 'excluded' : 'movies'
  const page = Math.max(1, intParam(qs.page) ?? 1)
  const [searchInput, setSearchInput] = useState(qs.search)
  const [editing, setEditing] = useState(false)

  // Add-movies search panel state
  const [addSearch, setAddSearch] = useState('')
  const [debouncedAdd, setDebouncedAdd] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  useEffect(() => {
    setSearchInput(qs.search)
  }, [qs.search])

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === qs.search) return
    const t = window.setTimeout(() => setQs({ search: trimmed }), 250)
    return () => window.clearTimeout(t)
  }, [searchInput, qs.search, setQs])

  useEffect(() => {
    const trimmed = addSearch.trim()
    const t = window.setTimeout(() => setDebouncedAdd(trimmed), 250)
    return () => window.clearTimeout(t)
  }, [addSearch])

  const category = useQuery({
    queryKey: queryKeys.adminCategory(categoryId),
    queryFn: ({ signal }) => adminCategoriesApi.get(categoryId, signal),
    enabled: validId,
  })

  useDocumentTitle(category.data ? `${category.data.name} · Category` : 'Category')

  const linkFilter = tab === 'excluded' ? 'excluded' : 'members'
  const membersQuery = {
    link: linkFilter as 'members' | 'excluded',
    search: qs.search || undefined,
    page,
    limit: 25,
  }

  const members = useQuery({
    queryKey: queryKeys.adminCategoryMovies(categoryId, linkFilter, membersQuery),
    queryFn: ({ signal }) => adminCategoriesApi.movies(categoryId, membersQuery, signal),
    enabled: validId && category.isSuccess,
  })

  const addCandidates = useQuery({
    queryKey: queryKeys.adminMovies({ search: debouncedAdd, limit: 10, page: 1 }),
    queryFn: ({ signal }) => adminMoviesApi.list({ search: debouncedAdd, limit: 10, page: 1 }, signal),
    enabled: validId && debouncedAdd.length > 0,
  })

  const updateMembership = useMutation({
    mutationFn: (body: CategoryMembersUpdate) => adminCategoriesApi.updateMovies(categoryId, body),
    onSuccess: (res, vars) => {
      const parts: string[] = []
      if (res.added > 0) parts.push(`${formatNumber(res.added)} added`)
      if (res.removed > 0) parts.push(`${formatNumber(res.removed)} ${vars.remove ? 'removed' : 'updated'}`)
      toast.success(parts.length ? `Category updated (${parts.join(', ')}).` : 'No membership changes needed.')

      if (vars.add?.length) {
        const addedSet = new Set(vars.add)
        setSelectedIds((prev) => prev.filter((x) => !addedSet.has(x)))
      }
      qc.invalidateQueries({ queryKey: queryKeys.adminCategory(categoryId) })
      qc.invalidateQueries({ queryKey: ['admin', 'category', categoryId, 'movies'] })
      invalidateCategoryData(qc)
      invalidateMovieData(qc)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  if (!validId) {
    return (
      <>
        <PageHeader
          title="Category not found"
          actions={
            <Link to="/admin/categories">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> All categories
              </Button>
            </Link>
          }
        />
        <ErrorState title="Invalid category ID" description="The requested category ID is invalid." />
      </>
    )
  }

  const cat = category.data

  const toggleSelect = (tmdbId: string) => {
    setSelectedIds((prev) => (prev.includes(tmdbId) ? prev.filter((x) => x !== tmdbId) : [...prev, tmdbId]))
  }

  return (
    <>
      <div className="mb-4">
        <Link to="/admin/categories" className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to categories
        </Link>
      </div>

      {category.isPending ? (
        <Skeleton className="mb-6 h-20 rounded-xl" />
      ) : category.isError ? (
        <ErrorState title="Could not load category" error={category.error} onRetry={() => category.refetch()} />
      ) : cat ? (
        <>
          <PageHeader
            title={cat.name}
            description={
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <CategoryIcon category={cat} className="h-7 w-7 text-sm" />
                {!cat.is_active && <Badge tone="warn">Hidden</Badge>}
                {!cat.show_on_discover && <Badge>Off home</Badge>}
                <span className="font-mono text-xs text-fg-subtle">/{cat.slug}</span>
                <span>
                  <strong className="tabular-nums text-fg">{formatNumber(cat.public_count)}</strong> playable /{' '}
                  <span className="tabular-nums">{formatNumber(cat.movie_count)}</span> total
                </span>
                <span className="text-fg-subtle">·</span>
                <span className="tabular-nums">{formatNumber(cat.auto_count)} auto</span>
                <span className="tabular-nums">{formatNumber(cat.manual_count)} manual</span>
                <span className="tabular-nums">{formatNumber(cat.excluded_count)} excluded</span>
              </span>
            }
            actions={
              <div className="flex flex-wrap gap-2">
                {cat.is_active && (
                  <Link to={`/category/${cat.slug}`} target="_blank" rel="noopener noreferrer">
                    <Button variant="secondary" size="sm">
                      <ExternalLink className="h-4 w-4" /> View on site
                    </Button>
                  </Link>
                )}
                <Button size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="h-4 w-4" /> Edit category
                </Button>
              </div>
            }
          />

          <div className="mb-6 rounded-xl bg-bg-elevated/60 px-4 py-3 text-xs text-fg-muted ring-1 ring-inset ring-white/10">
            {cat.description && <p className="mb-1 text-sm text-fg">{cat.description}</p>}
            <p>
              <span className="font-medium text-fg">Rules:</span> {describeRules(cat.rules)}
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            {/* Left column: Movies & Excluded tabs */}
            <Panel className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div role="tablist" aria-label="Category membership" className="flex gap-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'movies'}
                    onClick={() => setQs({ tab: 'movies' })}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      tab === 'movies' ? 'bg-brand-600 text-white' : 'text-fg-muted hover:bg-white/5 hover:text-fg',
                    )}
                  >
                    Movies ({formatNumber(cat.movie_count)})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'excluded'}
                    onClick={() => setQs({ tab: 'excluded' })}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      tab === 'excluded' ? 'bg-brand-600 text-white' : 'text-fg-muted hover:bg-white/5 hover:text-fg',
                    )}
                  >
                    Excluded ({formatNumber(cat.excluded_count)})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={`Filter ${tab}…`}
                    aria-label={`Filter ${tab}`}
                    className="pl-9"
                  />
                </div>
              </div>

              {tab === 'excluded' && (
                <p className="mb-3 rounded-lg bg-white/[0.03] px-3 py-2 text-xs text-fg-muted ring-1 ring-inset ring-white/5">
                  Movies that matched this category&apos;s rules but were removed by an admin. Putting one back lets the rules include it again.
                </p>
              )}

              {members.isPending ? (
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-14 rounded-lg" />
                  ))}
                </div>
              ) : members.isError ? (
                <ErrorState title="Could not load members" error={members.error} onRetry={() => members.refetch()} />
              ) : members.data.items.length === 0 ? (
                <EmptyState
                  title={tab === 'excluded' ? 'No excluded movies' : qs.search ? 'No matching movies in this category' : 'No movies in this category'}
                  description={
                    tab === 'excluded'
                      ? 'Auto-matched movies that you remove from this category appear here.'
                      : 'Add movies manually on the right, or edit the category rules.'
                  }
                />
              ) : (
                <>
                  <ul className="divide-y divide-white/5">
                    {members.data.items.map((m) => {
                      const badge = linkLabel(m.source)
                      return (
                        <li key={m.tmdb_id} className="flex items-center gap-3 py-2.5">
                          <Link to={`/admin/movies/${m.tmdb_id}`} className="h-12 w-8 shrink-0 overflow-hidden rounded bg-bg-surface ring-1 ring-white/10">
                            {m.poster_url ? <img src={m.poster_url} alt="" className="h-full w-full object-cover" /> : null}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link to={`/admin/movies/${m.tmdb_id}`} className="truncate text-sm font-medium text-fg hover:underline">
                                {m.title}
                              </Link>
                              <Badge tone={badge.tone}>{badge.text}</Badge>
                              {!m.is_active && <Badge tone="warn">Inactive</Badge>}
                              {!m.playable && <Badge tone="danger">Not playable</Badge>}
                            </div>
                            <p className="text-xs text-fg-subtle">
                              {m.year || '—'} · #{m.tmdb_id}
                            </p>
                          </div>
                          {tab === 'excluded' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={updateMembership.isPending}
                              onClick={() => updateMembership.mutate({ add: [m.tmdb_id] })}
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Put back
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={updateMembership.isPending}
                              title={m.source === 'auto' ? 'Removes and excludes from automatic rules' : 'Removes manual link'}
                              onClick={() => updateMembership.mutate({ remove: [m.tmdb_id] })}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-fg-muted" />
                              Remove
                            </Button>
                          )}
                        </li>
                      )
                    })}
                  </ul>

                  <Pagination
                    page={members.data.page}
                    totalPages={members.data.total_pages}
                    onChange={(p) => setQs({ page: String(p) }, { keepPage: true })}
                    className="mt-4"
                  />
                </>
              )}
            </Panel>

            {/* Right column: Add movies search */}
            <Panel title="Add movies" className="h-fit">
              <div className="space-y-3">
                <p className="text-xs text-fg-subtle">Search the catalog to pin movies manually, or select several at once.</p>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                  <Input
                    value={addSearch}
                    onChange={(e) => setAddSearch(e.target.value)}
                    placeholder="Search title or TMDB ID…"
                    aria-label="Search movies to add"
                    className="pl-9"
                  />
                </div>

                {selectedIds.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-brand-600/15 px-3 py-2 text-xs ring-1 ring-inset ring-brand-500/30">
                    <span className="font-medium text-fg">{selectedIds.length} selected</span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                        Clear
                      </Button>
                      <Button
                        size="sm"
                        loading={updateMembership.isPending}
                        onClick={() => updateMembership.mutate({ add: selectedIds })}
                      >
                        <Plus className="h-3.5 w-3.5" /> Add selected ({selectedIds.length})
                      </Button>
                    </div>
                  </div>
                )}

                {!debouncedAdd ? (
                  <p className="py-4 text-center text-xs text-fg-subtle">Type a title to search up to 10 movies.</p>
                ) : addCandidates.isPending ? (
                  <div className="space-y-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-12 rounded-lg" />
                    ))}
                  </div>
                ) : addCandidates.isError ? (
                  <ErrorState title="Search failed" error={addCandidates.error} onRetry={() => addCandidates.refetch()} />
                ) : addCandidates.data.movies.length === 0 ? (
                  <EmptyState title="No matching movies" description="Try another title or TMDB ID." />
                ) : (
                  <ul className="divide-y divide-white/5">
                    {addCandidates.data.movies.map((m) => {
                      const existing = m.category_links?.find((c) => c.id === categoryId)
                      const alreadyMember = existing && existing.source !== 'excluded'
                      const isExcluded = existing?.source === 'excluded'
                      const checked = selectedIds.includes(m.tmdb_id)
                      return (
                        <li key={m.tmdb_id} className="flex items-center gap-2.5 py-2">
                          <input
                            type="checkbox"
                            disabled={Boolean(alreadyMember)}
                            checked={checked}
                            onChange={() => toggleSelect(m.tmdb_id)}
                            aria-label={`Select ${m.title}`}
                            className="h-4 w-4 rounded border-white/20 bg-bg-surface accent-brand-600 disabled:opacity-40"
                          />
                          <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-bg-surface ring-1 ring-white/10">
                            {m.poster_url ? <img src={m.poster_url} alt="" className="h-full w-full object-cover" /> : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-fg">{m.title}</p>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                              <span>{m.year || '—'}</span>
                              {!m.is_active && <Badge tone="warn">Inactive</Badge>}
                              {m.stream_ok === false && <Badge tone="danger">No stream</Badge>}
                            </div>
                          </div>
                          {alreadyMember ? (
                            <Badge tone="ok">In category</Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={updateMembership.isPending}
                              onClick={() => updateMembership.mutate({ add: [m.tmdb_id] })}
                            >
                              {isExcluded ? 'Put back' : 'Add'}
                            </Button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </Panel>
          </div>

          <CategoryFormDialog open={editing} category={cat} onClose={() => setEditing(false)} />
        </>
      ) : null}
    </>
  )
}
