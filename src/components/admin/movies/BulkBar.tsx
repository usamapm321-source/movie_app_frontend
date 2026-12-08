import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, FolderMinus, FolderPlus, Star, StarOff, Trash2, X } from 'lucide-react'
import { adminMoviesApi } from '@/api/admin'
import { invalidateMovieData, useAdminCategories } from '@/hooks/queries'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog'
import { Field, Select } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { errorMessage } from '@/lib/errors'
import { formatNumber } from '@/lib/format'
import type { MovieBulkResult, MovieBulkUpdate } from '@/types/admin'

type BulkAction =
  | { kind: 'update'; label: string; patch: Omit<MovieBulkUpdate, 'ids'> }
  | { kind: 'delete' }

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))

/** Sums the API's per-request results (bulk is capped at 500 ids per call, bulk-delete at 200). */
async function runInChunks(ids: string[], size: number, call: (ids: string[]) => Promise<MovieBulkResult>): Promise<MovieBulkResult> {
  const total: MovieBulkResult = { updated: 0, missing: [], added: 0, removed: 0 }
  for (const part of chunk(ids, size)) {
    const r = await call(part)
    total.updated += r.updated
    total.missing.push(...(r.missing ?? []))
    total.added = (total.added ?? 0) + (r.added ?? 0)
    total.removed = (total.removed ?? 0) + (r.removed ?? 0)
  }
  return total
}

function bulkSummary(r: MovieBulkResult, verb = 'updated'): string {
  const parts = [`${formatNumber(r.updated)} ${verb}`]
  if (r.added) parts.push(`${formatNumber(r.added)} added to the category`)
  if (r.removed) parts.push(`${formatNumber(r.removed)} removed from the category`)
  if (r.missing?.length) parts.push(`${formatNumber(r.missing.length)} not found`)
  return parts.join(' · ')
}

function CategoryActionDialog({ mode, open, count, onClose, onPick, loading }: { mode: 'add' | 'remove'; open: boolean; count: number; onClose: () => void; onPick: (id: number) => void; loading: boolean }) {
  const categories = useAdminCategories()
  const [value, setValue] = useState('')
  return (
    <Dialog
      open={open}
      onClose={() => !loading && onClose()}
      title={mode === 'add' ? 'Add to category' : 'Remove from category'}
      description={`${formatNumber(count)} selected ${count === 1 ? 'movie' : 'movies'}.${mode === 'remove' ? ' Movies the category’s rules matched are excluded, so the rules won’t add them back.' : ''}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={() => value && onPick(Number(value))} disabled={!value} loading={loading}>
            {mode === 'add' ? 'Add' : 'Remove'}
          </Button>
        </>
      }
    >
      <Field label="Category">
        {(p) => (
          <Select {...p} value={value} onChange={(e) => setValue(e.target.value)} disabled={categories.isPending}>
            <option value="">{categories.isPending ? 'Loading…' : 'Choose a category'}</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {[c.icon, c.name].filter(Boolean).join(' ')}
                {c.is_active ? '' : ' (inactive)'}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {categories.isError ? <p className="mt-2 text-sm text-danger">{errorMessage(categories.error)}</p> : null}
    </Dialog>
  )
}

/** Shown while rows are selected: bulk show/hide/feature, category membership and delete. */
export function BulkBar({ ids, onClear }: { ids: string[]; onClear: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [dialog, setDialog] = useState<'add' | 'remove' | 'delete' | null>(null)

  const run = useMutation({
    mutationFn: async (action: BulkAction) =>
      action.kind === 'delete'
        ? runInChunks(ids, 200, (part) => adminMoviesApi.bulkDelete(part))
        : runInChunks(ids, 500, (part) => adminMoviesApi.bulk({ ids: part, ...action.patch })),
    onSuccess: (result, action) => {
      toast.success(action.kind === 'delete' ? 'Movies deleted.' : `${action.label}: done.`, {
        details: bulkSummary(result, action.kind === 'delete' ? 'deleted' : 'updated'),
      })
      setDialog(null)
      onClear()
      invalidateMovieData(qc)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  const update = (label: string, patch: Omit<MovieBulkUpdate, 'ids'>) => run.mutate({ kind: 'update', label, patch })
  const busy = run.isPending
  const n = ids.length

  return (
    <div role="region" aria-label="Bulk actions" className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-card border border-brand-500/30 bg-ink-850/95 px-3 py-2 shadow-card backdrop-blur lg:top-2">
      <span className="mr-1 text-sm font-medium text-fg" aria-live="polite">
        {formatNumber(n)} selected
      </span>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => update('Show', { is_active: true })} icon={<Eye className="h-4 w-4" />}>
        Show
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => update('Hide', { is_active: false })} icon={<EyeOff className="h-4 w-4" />}>
        Hide
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => update('Feature', { is_featured: true })} icon={<Star className="h-4 w-4" />}>
        Feature
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => update('Unfeature', { is_featured: false })} icon={<StarOff className="h-4 w-4" />}>
        Unfeature
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => setDialog('add')} icon={<FolderPlus className="h-4 w-4" />}>
        Add to category…
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => setDialog('remove')} icon={<FolderMinus className="h-4 w-4" />}>
        Remove from category…
      </Button>
      <Button size="sm" variant="outline" className="text-red-300 hover:border-red-500/50 hover:bg-red-500/10" disabled={busy} onClick={() => setDialog('delete')} icon={<Trash2 className="h-4 w-4" />}>
        Delete
      </Button>
      <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={onClear} icon={<X className="h-4 w-4" />}>
        Clear selection
      </Button>

      <CategoryActionDialog
        key={dialog ?? 'closed'}
        mode={dialog === 'remove' ? 'remove' : 'add'}
        open={dialog === 'add' || dialog === 'remove'}
        count={n}
        loading={busy}
        onClose={() => setDialog(null)}
        onPick={(id) =>
          dialog === 'remove'
            ? update('Remove from category', { remove_categories: [id] })
            : update('Add to category', { add_categories: [id] })
        }
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title={`Delete ${formatNumber(n)} ${n === 1 ? 'movie' : 'movies'}?`}
        description={
          <>
            They are removed with their subtitles, subtitle jobs, category links and uploaded images. This cannot be undone.{' '}
            <strong className="text-fg">A crawler may add them again</strong>, so hiding is usually better.
          </>
        }
        confirmLabel="Delete movies"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => run.mutate({ kind: 'delete' })}
      />
    </div>
  )
}
