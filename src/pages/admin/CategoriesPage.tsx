import { useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { adminCategoriesApi } from '@/api/admin'
import { invalidateCategoryData, queryKeys, useAdminCategories } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader } from '@/layouts/AdminLayout'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { Badge, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Toggle } from '@/components/ui/Toggle'
import { useToast } from '@/components/ui/Toast'
import { CategoryFormDialog } from '@/components/admin/categories/CategoryFormDialog'
import { CategoryIcon } from '@/components/admin/categories/CategoryIcon'
import { describeRules } from '@/components/admin/categories/rules'
import { errorMessage } from '@/lib/errors'
import { cn, formatNumber } from '@/lib/format'
import type { Category, CategoryUpdate } from '@/types/admin'

type ToggleField = 'is_active' | 'show_on_discover'

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function CategoriesPage() {
  useDocumentTitle('Categories')
  const qc = useQueryClient()
  const toast = useToast()
  const categories = useAdminCategories()
  const list = categories.data

  const [editing, setEditing] = useState<Category | null>(null)
  const [creating, setCreating] = useState(false)
  const [toDelete, setToDelete] = useState<Category | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [overId, setOverId] = useState<number | null>(null)

  // Reorder: the new order shows at once, then the full id list is saved; a failure puts the old order back
  const reorder = useMutation({
    mutationFn: (next: Category[]) => adminCategoriesApi.reorder(next.map((c) => c.id)),
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: queryKeys.adminCategories })
      const previous = qc.getQueryData<Category[]>(queryKeys.adminCategories)
      qc.setQueryData(queryKeys.adminCategories, next)
      return { previous }
    },
    onSuccess: (res) => qc.setQueryData(queryKeys.adminCategories, res.items),
    onError: (err, _next, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.adminCategories, ctx.previous)
      toast.error('The new order was not saved.', { details: errorMessage(err) })
    },
    onSettled: () => invalidateCategoryData(qc),
  })

  const move = (from: number, to: number) => {
    if (!list || to < 0 || to >= list.length || from === to) return
    reorder.mutate(moveItem(list, from, to))
  }

  const toggle = useMutation({
    mutationFn: ({ id, field, value }: { id: number; field: ToggleField; value: boolean }) =>
      adminCategoriesApi.update(id, { [field]: value } as CategoryUpdate),
    onMutate: async ({ id, field, value }) => {
      await qc.cancelQueries({ queryKey: queryKeys.adminCategories })
      const previous = qc.getQueryData<Category[]>(queryKeys.adminCategories)
      qc.setQueryData<Category[]>(queryKeys.adminCategories, (prev) => prev?.map((c) => (c.id === id ? { ...c, [field]: value } : c)))
      return { previous }
    },
    onSuccess: (c, { field }) => {
      qc.setQueryData<Category[]>(queryKeys.adminCategories, (prev) => prev?.map((x) => (x.id === c.id ? c : x)))
      const what = field === 'is_active' ? (c.is_active ? 'is now active' : 'is now hidden from the site') : c.show_on_discover ? 'now has a home row' : 'no longer has a home row'
      toast.success(`“${c.name}” ${what}.`)
    },
    onError: (err, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.adminCategories, ctx.previous)
      toast.error(errorMessage(err))
    },
    onSettled: () => invalidateCategoryData(qc),
  })

  const del = useMutation({
    mutationFn: (c: Category) => adminCategoriesApi.remove(c.id),
    onSuccess: (_r, c) => {
      toast.success(`“${c.name}” deleted.`, { details: 'Its movies stay in the catalog.' })
      setToDelete(null)
      qc.setQueryData<Category[]>(queryKeys.adminCategories, (prev) => prev?.filter((x) => x.id !== c.id))
      invalidateCategoryData(qc)
    },
  })

  const recategorize = useMutation({
    mutationFn: () => adminCategoriesApi.recategorize(),
    onSuccess: (r) => {
      toast.success('Rules re-applied to every movie.', {
        details: `${formatNumber(r.categories)} categories · ${formatNumber(r.movies)} movies · ${formatNumber(r.added)} added · ${formatNumber(r.removed)} removed`,
      })
      invalidateCategoryData(qc)
    },
    onError: (err) => toast.error('Could not re-apply the rules.', { details: errorMessage(err) }),
  })

  const onDrop = (e: DragEvent, targetId: number) => {
    e.preventDefault()
    if (!list || dragId === null) return
    move(
      list.findIndex((c) => c.id === dragId),
      list.findIndex((c) => c.id === targetId),
    )
    setDragId(null)
    setOverId(null)
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Browse categories on the site, in this order. Home rows follow it too."
        actions={
          <>
            <Button variant="outline" size="sm" loading={recategorize.isPending} onClick={() => recategorize.mutate()} icon={<RefreshCw className="h-4 w-4" />}>
              Re-apply all rules
            </Button>
            <Button size="sm" onClick={() => setCreating(true)} icon={<Plus className="h-4 w-4" />}>
              New category
            </Button>
          </>
        }
      />

      {categories.isError ? (
        <ErrorState title="Could not load categories" error={categories.error} onRetry={() => categories.refetch()} />
      ) : !list ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-card" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Create one and give it rules (genres, keywords, years) or add movies by hand."
          action={
            <Button size="sm" onClick={() => setCreating(true)} icon={<Plus className="h-4 w-4" />}>
              New category
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-xs text-fg-subtle">Drag the handle, or use the arrow buttons, to change the order. It is saved straight away.</p>
          <ol aria-label="Categories" className="space-y-2">
            {list.map((c, i) => (
              <li
                key={c.id}
                draggable
                onDragStart={(e) => {
                  setDragId(c.id)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', String(c.id))
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (overId !== c.id) setOverId(c.id)
                }}
                onDragLeave={() => setOverId((o) => (o === c.id ? null : o))}
                onDragEnd={() => {
                  setDragId(null)
                  setOverId(null)
                }}
                onDrop={(e) => onDrop(e, c.id)}
                className={cn(
                  'flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900 p-3 transition-colors lg:flex-row lg:items-center',
                  dragId === c.id && 'opacity-50',
                  overId === c.id && dragId !== c.id && 'border-brand-500/60 bg-brand-500/5',
                  !c.is_active && 'bg-ink-900/60',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex shrink-0 items-center">
                    <span className="cursor-grab p-1 text-fg-subtle active:cursor-grabbing" title="Drag to reorder" aria-hidden="true">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => move(i, i - 1)}
                        disabled={i === 0 || reorder.isPending}
                        className="rounded p-0.5 text-fg-muted hover:bg-white/5 hover:text-fg disabled:opacity-30"
                        aria-label={`Move ${c.name} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(i, i + 1)}
                        disabled={i === list.length - 1 || reorder.isPending}
                        className="rounded p-0.5 text-fg-muted hover:bg-white/5 hover:text-fg disabled:opacity-30"
                        aria-label={`Move ${c.name} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <CategoryIcon category={c} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/categories/${c.id}`} className="truncate font-medium text-fg hover:text-white">
                        {c.name}
                      </Link>
                      {!c.is_active ? <Badge tone="warn">Hidden</Badge> : null}
                      {c.color ? (
                        <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
                          <span className="h-3 w-3 rounded-full ring-1 ring-white/20" style={{ backgroundColor: c.color }} aria-hidden="true" />
                          <span className="font-mono">{c.color}</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate font-mono text-xs text-fg-subtle">/{c.slug}</p>
                    <p className="truncate text-xs text-fg-subtle" title={describeRules(c.rules)}>
                      {describeRules(c.rules)}
                    </p>
                  </div>
                </div>

                <dl className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted lg:w-64">
                  <div>
                    <dt className="sr-only">Playable / total</dt>
                    <dd>
                      <span className="text-sm font-semibold tabular-nums text-fg">{formatNumber(c.public_count)}</span> playable /{' '}
                      <span className="tabular-nums">{formatNumber(c.movie_count)}</span> total
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="sr-only">Links</dt>
                    <dd className="tabular-nums" title="Matched by the rules">
                      {formatNumber(c.auto_count)} auto
                    </dd>
                    <dd className="tabular-nums" title="Added by an admin">
                      {formatNumber(c.manual_count)} manual
                    </dd>
                    <dd className="tabular-nums" title="Rules matches an admin took out">
                      {formatNumber(c.excluded_count)} excluded
                    </dd>
                  </div>
                </dl>

                <div className="flex shrink-0 items-center gap-4">
                  <label className="flex items-center gap-2 text-xs text-fg-muted">
                    <Toggle
                      size="sm"
                      checked={c.is_active}
                      aria-label={`${c.name}: active`}
                      loading={toggle.isPending && toggle.variables?.id === c.id && toggle.variables.field === 'is_active'}
                      onChange={(v) => toggle.mutate({ id: c.id, field: 'is_active', value: v })}
                    />
                    Active
                  </label>
                  <label className="flex items-center gap-2 text-xs text-fg-muted">
                    <Toggle
                      size="sm"
                      checked={c.show_on_discover}
                      aria-label={`${c.name}: show on home`}
                      loading={toggle.isPending && toggle.variables?.id === c.id && toggle.variables.field === 'show_on_discover'}
                      onChange={(v) => toggle.mutate({ id: c.id, field: 'show_on_discover', value: v })}
                    />
                    On home
                  </label>
                  <div className="ml-auto flex gap-1">
                    <button type="button" onClick={() => setEditing(c)} className="rounded-md p-2 text-fg-muted hover:bg-white/5 hover:text-fg" aria-label={`Edit ${c.name}`} title="Edit">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        del.reset()
                        setToDelete(c)
                      }}
                      className="rounded-md p-2 text-fg-muted hover:bg-red-500/10 hover:text-red-300"
                      aria-label={`Delete ${c.name}`}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      <CategoryFormDialog open={creating} onClose={() => setCreating(false)} />
      <CategoryFormDialog open={Boolean(editing)} category={editing ?? undefined} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete category?"
        description={
          <>
            <strong className="text-fg">{toDelete?.name}</strong> and its home row will be removed. The movies in it are kept; only their links to
            this category and its image are deleted. To hide it for now instead, switch it off.
          </>
        }
        confirmLabel="Delete category"
        loading={del.isPending}
        error={del.isError ? errorMessage(del.error) : null}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete)}
      />
    </>
  )
}
