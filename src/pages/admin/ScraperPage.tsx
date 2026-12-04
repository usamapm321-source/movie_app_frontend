import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertTriangle, Play, RefreshCw } from 'lucide-react'
import { ApiError } from '@/api/client'
import { adminApi, scraperApi } from '@/api/admin'
import { queryKeys } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader, Panel } from '@/layouts/AdminLayout'
import { ScraperStatusSummary } from '@/components/admin/ScraperStatusCard'
import {
  AutoCrawlPanel,
  BackgroundCrawlersPanel,
  CatalogCoveragePanel,
  FawesomeWatchPanel,
  StreamSweeperPanel,
} from '@/components/admin/ScraperPanels'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, Input, Select } from '@/components/ui/Field'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Spinner } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/Toast'
import { errorMessage } from '@/lib/errors'
import { categoryLabel, formatNumber } from '@/lib/format'
import { normalizeCrawls, normalizeScrapeCount } from '@/lib/scraper'
import { FLIXKISS_CATALOGS } from '@/types/admin'

const int = (min: number, max: number) =>
  z.coerce
    .number({ invalid_type_error: 'Enter a number.' })
    .int('Whole numbers only.')
    .min(min, `At least ${min}.`)
    .max(max, `At most ${max}.`)

// Limits mirror BatchScrapeRequest / FawesomeScrapeRequest in app/schemas.py
const catalogSchema = z.object({
  category: z.enum(FLIXKISS_CATALOGS),
  pages: int(1, 50),
  start_page: int(1, 500),
  limit: int(1, 1000),
  skip_existing: z.boolean(),
  get_m3u8: z.boolean(),
})
const fawesomeSchema = z.object({
  limit: int(1, 20000),
  offset: int(0, 1_000_000),
  only_with_stream: z.boolean(),
  skip_existing: z.boolean(),
})
const idSchema = z.object({
  id: z.string().trim().min(1, 'Enter an ID.').regex(/^[A-Za-z0-9_-]+$/, 'Letters, digits, - and _ only.'),
})

const UNAVAILABLE_STATUSES = new Set([404, 405, 501])

function isUnavailableEndpoint(err: unknown): boolean {
  return err instanceof ApiError && UNAVAILABLE_STATUSES.has(err.status)
}

function useInvalidateAfterScrape() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.scraperStatus })
    qc.invalidateQueries({ queryKey: queryKeys.scrapeCount })
    qc.invalidateQueries({ queryKey: queryKeys.crawls })
    qc.invalidateQueries({ queryKey: queryKeys.stats })
    qc.invalidateQueries({ queryKey: ['movies'] })
  }
}

function PreparingNotice({ detail }: { detail: string }) {
  return (
    <p role="status" className="flex items-center gap-2 rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
      <Spinner className="h-3.5 w-3.5 shrink-0" />
      <span>
        <strong>Preparing catalog queue...</strong> {detail}
      </span>
    </p>
  )
}

function CatalogForm({ disabled }: { disabled: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const invalidate = useInvalidateAfterScrape()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof catalogSchema>>({
    resolver: zodResolver(catalogSchema),
    defaultValues: { category: 'popular', pages: 5, start_page: 1, limit: 20, skip_existing: true, get_m3u8: true },
  })
  const run = useMutation({
    mutationFn: scraperApi.catalog,
    onSuccess: (r) => {
      toast.success(r.message)
      invalidate()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        qc.invalidateQueries({ queryKey: queryKeys.scraperStatus })
      }
    },
  })
  return (
    <form noValidate onSubmit={handleSubmit((v) => run.mutate(v))} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Catalog" error={errors.category?.message} className="sm:col-span-2">
          {(p) => (
            <Select {...p} {...register('category')}>
              {FLIXKISS_CATALOGS.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Max new movies" error={errors.limit?.message}>
          {(p) => <Input {...p} {...register('limit')} type="number" min={1} max={1000} />}
        </Field>
        <Field label="Pages to scan" error={errors.pages?.message} hint="20 movies per page">
          {(p) => <Input {...p} {...register('pages')} type="number" min={1} max={50} />}
        </Field>
        <Field label="Start page" error={errors.start_page?.message}>
          {(p) => <Input {...p} {...register('start_page')} type="number" min={1} max={500} />}
        </Field>
      </div>
      <Checkbox
        {...register('skip_existing')}
        label="Skip movies already in the database"
        description="Turn off to re-scrape them, e.g. to refresh expired streams."
      />
      <Checkbox {...register('get_m3u8')} label="Capture the .m3u8 stream" />
      {run.isPending ? <PreparingNotice detail="Scanning catalog pages and collecting IDs can take 15–60s." /> : null}
      {run.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(run.error)}</p> : null}
      <Button type="submit" loading={run.isPending} disabled={disabled} icon={<Play className="h-4 w-4" />}>
        {run.isPending ? 'Preparing catalog queue...' : 'Start catalog scrape'}
      </Button>
    </form>
  )
}

function FawesomeForm({ disabled }: { disabled: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const invalidate = useInvalidateAfterScrape()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof fawesomeSchema>>({
    resolver: zodResolver(fawesomeSchema),
    defaultValues: { limit: 50, offset: 0, only_with_stream: true, skip_existing: true },
  })
  const run = useMutation({
    mutationFn: scraperApi.fawesomeCatalog,
    onSuccess: (r) => {
      toast.success(`${r.message} ${formatNumber(r.candidates_to_scan)} candidates (${formatNumber(r.movies_on_site)} on Fawesome).`)
      invalidate()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        qc.invalidateQueries({ queryKey: queryKeys.scraperStatus })
      }
    },
  })
  return (
    <form noValidate onSubmit={handleSubmit((v) => run.mutate(v))} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Max new movies" error={errors.limit?.message}>
          {(p) => <Input {...p} {...register('limit')} type="number" min={1} />}
        </Field>
        <Field label="Sitemap offset" error={errors.offset?.message} hint="Skip this many entries first">
          {(p) => <Input {...p} {...register('offset')} type="number" min={0} />}
        </Field>
      </div>
      <Checkbox
        {...register('only_with_stream')}
        label="Only store movies with a playable stream"
        description="Many titles are geo-restricted or DRM-protected."
      />
      <Checkbox {...register('skip_existing')} label="Skip movies already stored with a stream" />
      {run.isPending ? <PreparingNotice detail="Fetching sitemap and filtering candidates can take 15–60s." /> : null}
      {run.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(run.error)}</p> : null}
      <Button type="submit" loading={run.isPending} disabled={disabled} icon={<Play className="h-4 w-4" />}>
        {run.isPending ? 'Preparing catalog queue...' : 'Start Fawesome scrape'}
      </Button>
    </form>
  )
}

function SingleScrapeForm({ kind }: { kind: 'flixkiss' | 'fawesome' }) {
  const toast = useToast()
  const invalidate = useInvalidateAfterScrape()
  const [lastResult, setLastResult] = useState<{ id: string; title?: string; queued?: boolean; message?: string } | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof idSchema>>({ resolver: zodResolver(idSchema), defaultValues: { id: '' } })
  const run = useMutation({
    mutationFn: ({ id }: { id: string }) => (kind === 'flixkiss' ? scraperApi.movie(id, true) : scraperApi.fawesomeMovie(id)),
    onSuccess: (r, { id }) => {
      if (r.movie) {
        setLastResult({ id, title: r.movie.title })
        toast.success(`Scraped “${r.movie.title ?? id}”.`)
      } else {
        setLastResult({ id, queued: true, message: r.message })
        toast.success(r.message || `Queued scrape for ID ${id}.`)
      }
      invalidate()
    },
  })
  return (
    <form noValidate onSubmit={handleSubmit((v) => run.mutate(v))} className="space-y-3">
      <Field
        label={kind === 'flixkiss' ? 'TMDB movie ID' : 'Fawesome movie ID'}
        error={errors.id?.message}
        hint={kind === 'flixkiss' ? 'TV shows and series are rejected. Runs asynchronously in browser.' : undefined}
      >
        {(p) => (
          <div className="flex gap-2">
            <Input
              {...p}
              {...register('id')}
              placeholder={kind === 'flixkiss' ? 'e.g. 1423191' : 'e.g. 10844132'}
              className="font-mono"
            />
            <Button type="submit" variant="secondary" loading={run.isPending}>
              Scrape
            </Button>
          </div>
        )}
      </Field>
      {run.isPending ? (
        <p role="status" className="flex items-center gap-2 text-xs text-sky-200">
          <Spinner className="h-3.5 w-3.5 shrink-0" />
          <span>{kind === 'flixkiss' ? 'Scraping in browser... (may take up to a minute)' : 'Scraping movie...'}</span>
        </p>
      ) : null}
      {run.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(run.error)}</p> : null}
      {lastResult && !run.isPending && !run.isError ? (
        lastResult.queued ? (
          <p className="text-sm text-fg-muted">
            {lastResult.message || `Queued scrape for ID ${lastResult.id}.`} Runs in background (~15–45s) —{' '}
            <Link to={`/admin/movies/${encodeURIComponent(lastResult.id)}`} className="text-fg underline underline-offset-4 hover:text-white">
              open movie record
            </Link>
            .
          </p>
        ) : (
          <p className="text-sm text-fg-muted">
            Saved{' '}
            <Link to={`/admin/movies/${encodeURIComponent(lastResult.id)}`} className="text-fg underline underline-offset-4 hover:text-white">
              {lastResult.title ?? lastResult.id}
            </Link>
            .
          </p>
        )
      ) : null}
    </form>
  )
}

function useWatcherTrigger(
  mutationFn: () => Promise<{ message?: string } | undefined>,
  options: {
    successMessage: string
    conflictMessage: string
    invalidateKeys: ReadonlyArray<readonly unknown[]>
  },
) {
  const toast = useToast()
  const qc = useQueryClient()
  const invalidate = () => {
    for (const key of options.invalidateKeys) {
      qc.invalidateQueries({ queryKey: key })
    }
  }
  return useMutation({
    mutationFn,
    onSuccess: (res) => {
      toast.success(res?.message || options.successMessage)
      invalidate()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(errorMessage(err, options.conflictMessage))
        invalidate()
        return
      }
      toast.error(errorMessage(err))
    },
  })
}

export function ScraperPage() {
  useDocumentTitle('Scraper')
  const qc = useQueryClient()

  const status = useQuery({
    queryKey: queryKeys.scraperStatus,
    queryFn: ({ signal }) => scraperApi.status(signal),
    refetchInterval: (q) => (q.state.data?.is_running ? 2000 : 10000),
  })

  const streamStatus = useQuery({
    queryKey: queryKeys.streamSweepStatus,
    queryFn: ({ signal }) => adminApi.streamStatus(signal),
    refetchInterval: (q) => (q.state.data?.is_running ? 4000 : 30000),
  })

  const autoCrawlStatus = useQuery({
    queryKey: queryKeys.autoCrawlStatus,
    queryFn: ({ signal }) => adminApi.autoCrawlStatus(signal),
    refetchInterval: (q) => (q.state.data?.is_running ? 4000 : 30000),
  })

  const fawesomeWatchStatus = useQuery({
    queryKey: queryKeys.fawesomeWatchStatus,
    queryFn: ({ signal }) => adminApi.fawesomeWatchStatus(signal),
    refetchInterval: (q) => (q.state.data?.is_running ? 4000 : 30000),
  })

  const embeddedCrawls = normalizeCrawls(status.data?.crawls ?? status.data?.crawlers)
  const crawlsQuery = useQuery({
    queryKey: queryKeys.crawls,
    queryFn: ({ signal }) => adminApi.crawls(signal),
    enabled: status.isFetched && embeddedCrawls === null,
    retry: false,
    refetchInterval: (q) => {
      if (isUnavailableEndpoint(q.state.error)) return false
      const parsed = normalizeCrawls(q.state.data)
      return parsed?.flixkiss?.isRunning || parsed?.fawesome?.isRunning ? 4000 : 15000
    },
  })

  const crawlsData = embeddedCrawls ?? normalizeCrawls(crawlsQuery.data)
  const crawlsUnavailable = embeddedCrawls === null && isUnavailableEndpoint(crawlsQuery.error)

  const running = Boolean(status.data?.is_running)
  const streamRunning = Boolean(streamStatus.data?.is_running)
  const autoCrawlRunning = Boolean(autoCrawlStatus.data?.is_running)
  const fawesomeWatchRunning = Boolean(fawesomeWatchStatus.data?.is_running)
  const crawlerRunning = Boolean(crawlsData?.flixkiss?.isRunning || crawlsData?.fawesome?.isRunning)
  const anyJobRunning = running || streamRunning || autoCrawlRunning || fawesomeWatchRunning || crawlerRunning

  const countQuery = useQuery({
    queryKey: queryKeys.scrapeCount,
    queryFn: ({ signal }) => scraperApi.count(signal),
    refetchInterval: anyJobRunning ? 10000 : 30000,
  })

  const statsQuery = useQuery({
    queryKey: queryKeys.stats,
    queryFn: ({ signal }) => adminApi.stats(signal),
    refetchInterval: anyJobRunning ? 10000 : 30000,
  })

  const coverageData =
    countQuery.data !== undefined || statsQuery.data !== undefined
      ? normalizeScrapeCount(countQuery.data, statsQuery.data)
      : undefined

  // Refresh derived counts and movie lists when any background watcher or scrape finishes
  const prevBusyRef = useRef({ running: false, streamRunning: false, autoCrawlRunning: false, fawesomeWatchRunning: false })
  useEffect(() => {
    const prev = prevBusyRef.current
    if (
      (prev.running && !running) ||
      (prev.streamRunning && !streamRunning) ||
      (prev.autoCrawlRunning && !autoCrawlRunning) ||
      (prev.fawesomeWatchRunning && !fawesomeWatchRunning)
    ) {
      qc.invalidateQueries({ queryKey: queryKeys.scrapeCount })
      qc.invalidateQueries({ queryKey: queryKeys.stats })
      qc.invalidateQueries({ queryKey: ['movies'] })
    }
    prevBusyRef.current = { running, streamRunning, autoCrawlRunning, fawesomeWatchRunning }
  }, [running, streamRunning, autoCrawlRunning, fawesomeWatchRunning, qc])

  const sweepMutation = useWatcherTrigger(adminApi.triggerStreamSweep, {
    successMessage: 'Stream sweep started.',
    conflictMessage: 'A stream sweep is already running.',
    invalidateKeys: [queryKeys.streamSweepStatus],
  })

  const autoCrawlMutation = useWatcherTrigger(adminApi.triggerAutoCrawl, {
    successMessage: 'Auto-crawl started.',
    conflictMessage: 'A scraper or auto-crawl run is already active.',
    invalidateKeys: [queryKeys.autoCrawlStatus, queryKeys.scraperStatus],
  })

  const fawesomeWatchMutation = useWatcherTrigger(adminApi.triggerFawesomeWatch, {
    successMessage: 'Fawesome watch started.',
    conflictMessage: 'A Fawesome watch run is already in progress.',
    invalidateKeys: [queryKeys.fawesomeWatchStatus],
  })

  const refreshAll = () => {
    status.refetch()
    streamStatus.refetch()
    autoCrawlStatus.refetch()
    fawesomeWatchStatus.refetch()
    countQuery.refetch()
    statsQuery.refetch()
    if (embeddedCrawls === null) crawlsQuery.refetch()
  }

  const anyFetching =
    status.isFetching ||
    streamStatus.isFetching ||
    autoCrawlStatus.isFetching ||
    fawesomeWatchStatus.isFetching ||
    countQuery.isFetching ||
    statsQuery.isFetching ||
    crawlsQuery.isFetching
  const errors = status.data?.errors ?? []

  return (
    <>
      <PageHeader
        title="Scraper"
        description="Monitor catalog sync coverage, automatic watchers, stream health, and run new imports."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            loading={anyFetching}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
        }
      />

      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Status">
            {status.isError ? (
              <ErrorState compact title="Could not load scraper status" error={status.error} onRetry={() => status.refetch()} />
            ) : status.data ? (
              <ScraperStatusSummary state={status.data} />
            ) : (
              <Skeleton className="h-16 w-full" />
            )}
            <p className="mt-4 text-xs text-fg-subtle">
              Tracks in-memory API scrapes. Automatic watchers, CLI crawlers, and catalog counts reflect live worker &amp; DB state.
            </p>
          </Panel>

          <StreamSweeperPanel
            data={streamStatus.data}
            isPending={streamStatus.isPending}
            isError={streamStatus.isError}
            error={streamStatus.error}
            onRetry={() => streamStatus.refetch()}
            onSweep={() => sweepMutation.mutate()}
            sweepPending={sweepMutation.isPending}
          />

          <AutoCrawlPanel
            data={autoCrawlStatus.data}
            isPending={autoCrawlStatus.isPending}
            isError={autoCrawlStatus.isError}
            error={autoCrawlStatus.error}
            scraperRunning={running}
            onRetry={() => autoCrawlStatus.refetch()}
            onRun={() => autoCrawlMutation.mutate()}
            runPending={autoCrawlMutation.isPending}
          />

          <FawesomeWatchPanel
            data={fawesomeWatchStatus.data}
            isPending={fawesomeWatchStatus.isPending}
            isError={fawesomeWatchStatus.isError}
            error={fawesomeWatchStatus.error}
            onRetry={() => fawesomeWatchStatus.refetch()}
            onRun={() => fawesomeWatchMutation.mutate()}
            runPending={fawesomeWatchMutation.isPending}
          />
        </div>

        <BackgroundCrawlersPanel
          data={crawlsData}
          isPending={status.isPending || (embeddedCrawls === null && crawlsQuery.isPending)}
          isError={crawlsQuery.isError}
          error={crawlsQuery.error}
          endpointUnavailable={crawlsUnavailable}
          onRetry={() => crawlsQuery.refetch()}
        />

        <CatalogCoveragePanel
          data={coverageData}
          isPending={countQuery.isPending && statsQuery.isPending}
          isError={countQuery.isError && statsQuery.isError}
          error={countQuery.error ?? statsQuery.error}
          siteCountError={statsQuery.data && countQuery.isError ? countQuery.error : undefined}
          onRetry={() => {
            countQuery.refetch()
            statsQuery.refetch()
          }}
        />

        {errors.length ? (
          <Panel title={`Errors from the last run (${errors.length})`}>
            <ul className="scrollbar-thin max-h-64 space-y-2 overflow-y-auto text-sm">
              {errors.map((e, i) => (
                <li key={i} className="flex gap-2 rounded-lg bg-ink-850 px-3 py-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-fg-subtle">{e.tmdb_id ? `ID ${e.tmdb_id}` : e.url}</p>
                    <p className="break-words text-fg-muted">{e.error}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        {running || autoCrawlRunning ? (
          <p role="status" className="rounded-lg border border-sky-500/20 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
            A batch scrape is running. New batch scrapes are disabled until it finishes.
          </p>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="FlixKiss catalog">
            <CatalogForm disabled={running || autoCrawlRunning} />
          </Panel>
          <Panel title="Fawesome catalog">
            <FawesomeForm disabled={running || autoCrawlRunning} />
          </Panel>
          <Panel title="Single FlixKiss movie">
            <SingleScrapeForm kind="flixkiss" />
          </Panel>
          <Panel title="Single Fawesome movie">
            <SingleScrapeForm kind="fawesome" />
          </Panel>
        </div>
      </div>
    </>
  )
}
