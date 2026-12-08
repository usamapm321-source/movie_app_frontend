import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Save } from 'lucide-react'
import { adminMoviesApi } from '@/api/admin'
import { invalidateCategoryData, invalidateMovieData, queryKeys, useAdminCategories } from '@/hooks/queries'
import { Panel } from '@/layouts/AdminLayout'
import { Button } from '@/components/ui/Button'
import { Badge, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { CategoryIcon } from '@/components/admin/categories/CategoryIcon'
import { errorMessage } from '@/lib/errors'
import type { AdminCategoryLink, AdminMovie, CategoryLinkSource } from '@/types/admin'

function sourceBadge(source?: CategoryLinkSource) {
  if (source === 'manual') return <Badge tone="brand">Manual</Badge>
  if (source === 'excluded') return <Badge tone="warn">Excluded</Badge>
  if (source === 'auto') return <Badge tone="neutral">Auto</Badge>
  return null
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  const sa = [...a].sort((x, y) => x - y)
  const sb = [...b].sort((x, y) => x - y)
  return sa.every((v, i) => v === sb[i])
}

/** Category memberships for a single movie; saves independently of metadata edits. */
export function MovieCategoriesPanel({ movie }: { movie: AdminMovie }) {
  const qc = useQueryClient()
  const toast = useToast()
  const categories = useAdminCategories()

  const initialIds = useMemo(
    () => (movie.category_links ?? []).filter((l) => l.source !== 'excluded').map((l) => l.id),
    [movie.category_links],
  )
  const [selected, setSelected] = useState<number[]>(initialIds)

  useEffect(() => {
    setSelected(initialIds)
  }, [initialIds])

  const linkByCategory = useMemo(() => {
    const map = new Map<number, AdminCategoryLink>()
    for (const l of movie.category_links ?? []) map.set(l.id, l)
    return map
  }, [movie.category_links])

  const dirty = !sameIds(selected, initialIds)
  const hasManualOrExcluded = (movie.category_links ?? []).some((l) => l.source === 'manual' || l.source === 'excluded')

  const sync = (updated: AdminMovie, message: string) => {
    qc.setQueryData(queryKeys.adminMovie(movie.tmdb_id), updated)
    invalidateMovieData(qc, movie.tmdb_id)
    invalidateCategoryData(qc)
    toast.success(message)
  }

  const save = useMutation({
    mutationFn: () => adminMoviesApi.setCategories(movie.tmdb_id, selected),
    onSuccess: (updated) => sync(updated, 'Categories updated.'),
    onError: (e) => toast.error(errorMessage(e)),
  })

  const resetToRules = useMutation({
    mutationFn: () => adminMoviesApi.resetCategories(movie.tmdb_id),
    onSuccess: (updated) => sync(updated, 'Category links reset to automatic rules.'),
    onError: (e) => toast.error(errorMessage(e)),
  })

  const toggle = (catId: number) => {
    setSelected((prev) => (prev.includes(catId) ? prev.filter((x) => x !== catId) : [...prev, catId]))
  }

  return (
    <Panel
      title="Browse categories"
      actions={
        hasManualOrExcluded ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={resetToRules.isPending}
            onClick={() => resetToRules.mutate()}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Reset to rules
          </Button>
        ) : null
      }
    >
      <p className="mb-4 text-xs text-fg-subtle">
        Auto matches come from category rules. Unchecking an Auto category excludes it; Reset to rules clears manual overrides.
      </p>
      {categories.isError ? (
        <ErrorState compact title="Could not load categories" error={categories.error} onRetry={() => categories.refetch()} />
      ) : categories.isPending || !categories.data ? (
        <Skeleton className="h-28 w-full rounded-lg" />
      ) : categories.data.length === 0 ? (
        <p className="text-sm text-fg-subtle">No browse categories have been created yet.</p>
      ) : (
        <div className="space-y-4">
          <ul className="grid gap-2 sm:grid-cols-2">
            {categories.data.map((c) => {
              const checked = selected.includes(c.id)
              const link = linkByCategory.get(c.id)
              return (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-ink-700 bg-ink-850/50 px-3 py-2 text-sm hover:border-ink-600">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(c.id)}
                      className="h-4 w-4 shrink-0 cursor-pointer accent-brand-600"
                    />
                    <CategoryIcon category={c} className="h-7 w-7 text-sm" />
                    <span className="min-w-0 flex-1 truncate font-medium text-fg">
                      {c.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {sourceBadge(link?.source)}
                      {!c.is_active ? <Badge tone="warn">Hidden</Badge> : null}
                      <Link
                        to={`/admin/categories/${c.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs text-fg-subtle hover:text-fg hover:underline"
                      >
                        Open
                      </Link>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>

          {dirty ? (
            <div className="flex items-center justify-end gap-2 border-t border-ink-700 pt-3">
              <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => setSelected(initialIds)}>
                Discard
              </Button>
              <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()} icon={<Save className="h-3.5 w-3.5" />}>
                Save categories
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  )
}
