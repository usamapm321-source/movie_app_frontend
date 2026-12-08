import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { adminCategoriesApi } from '@/api/admin'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { Spinner } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/errors'
import { formatNumber } from '@/lib/format'
import type { CategoryRules } from '@/types/admin'
import { hasRules } from './rules'

/**
 * Live "Matches N movies" for the rules being edited: debounced 500 ms, nothing saved. A newer rule set cancels
 * the request for the old one (the query's AbortSignal).
 */
export function RulesPreview({ rules }: { rules: CategoryRules }) {
  const debounced = useDebouncedValue(rules, 500)
  const active = hasRules(debounced)
  const preview = useQuery({
    queryKey: ['admin', 'category-preview', debounced],
    queryFn: ({ signal }) => adminCategoriesApi.preview(debounced, signal),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
  const settling = hasRules(rules) !== active || JSON.stringify(rules) !== JSON.stringify(debounced)

  return (
    <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
      <div className="flex items-center gap-2 text-sm">
        <Sparkles className="h-4 w-4 text-brand-400" aria-hidden="true" />
        <p aria-live="polite" className="font-medium text-fg">
          {!active && !hasRules(rules)
            ? 'No rules: a hand-picked category. Add movies to it from its page.'
            : preview.isError
              ? `Preview failed: ${errorMessage(preview.error)}`
              : preview.data
                ? `Matches ${formatNumber(preview.data.matches)} ${preview.data.matches === 1 ? 'movie' : 'movies'}`
                : 'Checking matches…'}
        </p>
        {active && (preview.isFetching || settling) ? <Spinner className="h-3.5 w-3.5 text-fg-muted" /> : null}
      </div>
      {active && preview.data?.sample.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Sample matches">
          {preview.data.sample.slice(0, 12).map((m) => (
            <li key={m.tmdb_id} className="rounded-md bg-white/5 px-2 py-0.5 text-xs text-fg-muted">
              {m.title}
              {m.year ? <span className="text-fg-subtle"> ({m.year})</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-xs text-fg-subtle">
        A movie matches when any genre, tag, title keyword or keyword matches, and its year is inside the range when one is set.
      </p>
    </div>
  )
}
