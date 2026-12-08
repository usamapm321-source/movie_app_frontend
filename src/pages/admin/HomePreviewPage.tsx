import { ExternalLink, Info, RefreshCw } from 'lucide-react'
import { useHome } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader, Panel } from '@/layouts/AdminLayout'
import { FeaturedStrip, PreviewRow } from '@/components/admin/misc/HomePreview'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { formatNumber } from '@/lib/format'

/** GET /api/movies/home as viewers get it, with every card linking to the editor. */
export function HomePreviewPage() {
  useDocumentTitle('Home preview')
  const home = useHome({ staleTime: 0 })
  const data = home.data

  return (
    <>
      <PageHeader
        title="Home preview"
        description="The public home page as viewers see it. Cards open the movie editor; category headings open the category."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => home.refetch()} loading={home.isFetching} icon={<RefreshCw className="h-4 w-4" />}>
              Refresh
            </Button>
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-ink-600 px-3 text-sm font-medium text-fg hover:border-ink-500 hover:bg-ink-800"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open public home
            </a>
          </>
        }
      />

      <p className="mb-6 flex gap-2 rounded-lg bg-sky-500/10 p-3 text-sm text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        The server caches the home for 2 minutes; admin edits clear that cache.
      </p>

      {home.isError ? (
        <ErrorState title="Could not load the home page" error={home.error} onRetry={() => home.refetch()} />
      ) : !data ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
        </div>
      ) : data.featured.length === 0 && data.rows.length === 0 ? (
        <EmptyState title="The home page is empty" description="Viewers see an empty catalog: no playable movies yet." />
      ) : (
        <div className="space-y-6">
          <Panel title={`Featured banner (${data.featured.length})`}>
            <FeaturedStrip movies={data.featured} />
          </Panel>
          <p className="text-sm text-fg-muted">
            {data.rows.length} rows · {formatNumber(data.rows.reduce((n, r) => n + r.movies.length, 0))} movies
          </p>
          {data.rows.map((r) => (
            <PreviewRow key={r.key} row={r} />
          ))}
        </div>
      )}
    </>
  )
}
