import type { ReactNode } from 'react'
import { Activity, CheckCircle2, Circle, Database, Play, Radio } from 'lucide-react'
import { Panel } from '@/layouts/AdminLayout'
import { Button } from '@/components/ui/Button'
import { Badge, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Spinner } from '@/components/ui/Spinner'
import { categoryLabel, cn, formatDate, formatNumber, formatRelative, sourceLabel } from '@/lib/format'
import type {
  AutoCrawlStatus,
  CrawlerProgress,
  FawesomeWatchStatus,
  NormalizedCrawls,
  NormalizedScrapeCount,
  StreamSweepStatus,
} from '@/types/admin'

function MetricTile({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: string | number
  tone?: 'default' | 'ok' | 'warn' | 'danger'
}) {
  const toneCls =
    tone === 'ok'
      ? 'text-ok'
      : tone === 'warn'
        ? 'text-warn'
        : tone === 'danger'
          ? 'text-danger'
          : 'text-white'
  return (
    <div className="rounded-lg bg-ink-850 px-3 py-2">
      <p className="text-xs text-fg-subtle">{label}</p>
      <p className={cn('mt-0.5 text-lg font-semibold tabular-nums', toneCls)}>
        {typeof value === 'number' ? formatNumber(value) : value}
      </p>
    </div>
  )
}

function ProgressBar({
  value,
  max,
  label,
  barClass = 'bg-sky-400',
}: {
  value: number
  max: number
  label: string
  barClass?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      className="h-1.5 rounded-full bg-ink-700"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={cn('h-1.5 rounded-full transition-all', barClass)} style={{ width: `${pct}%` }} />
    </div>
  )
}

interface WatcherCardProps {
  title: string
  actionLabel: string
  onAction: () => void
  actionPending: boolean
  actionDisabled?: boolean
  isPending: boolean
  isError: boolean
  error: unknown
  errorTitle: string
  onRetry: () => void
  isRunning: boolean
  hasResult: boolean
  enabled?: boolean
  intervalMinutes?: number
  disabledBadgeText: string
  runningText: string
  lastStartedAt?: string | null
  lastFinishedAt?: string | null
  badges?: ReactNode
  children: ReactNode
}

function WatcherStatusCard({
  title,
  actionLabel,
  onAction,
  actionPending,
  actionDisabled,
  isPending,
  isError,
  error,
  errorTitle,
  onRetry,
  isRunning,
  hasResult,
  enabled,
  intervalMinutes,
  disabledBadgeText,
  runningText,
  lastStartedAt,
  lastFinishedAt,
  badges,
  children,
}: WatcherCardProps) {
  return (
    <Panel
      title={title}
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={onAction}
          loading={actionPending}
          disabled={isRunning || isPending || actionDisabled}
          icon={<Play className="h-3.5 w-3.5" />}
        >
          {actionLabel}
        </Button>
      }
    >
      {isError ? (
        <ErrorState compact title={errorTitle} error={error} onRetry={onRetry} />
      ) : isPending ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {isRunning ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-300">
                  <Spinner className="h-4 w-4" />
                </span>
              ) : hasResult ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-ok">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-fg-subtle">
                  <Radio className="h-4 w-4" />
                </span>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                  <span>{isRunning ? 'Running' : 'Idle'}</span>
                  <Badge tone={enabled ? 'ok' : 'neutral'}>
                    {enabled ? `Auto every ${intervalMinutes}m` : disabledBadgeText}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-fg-subtle">
                  {isRunning ? (
                    runningText
                  ) : (
                    <>
                      Started:{' '}
                      <span title={formatDate(lastStartedAt, true)}>{formatRelative(lastStartedAt)}</span>
                      {' · '}Finished:{' '}
                      <span title={formatDate(lastFinishedAt, true)}>{formatRelative(lastFinishedAt)}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            {badges ? <div className="flex flex-wrap gap-1.5">{badges}</div> : null}
          </div>
          {children}
        </div>
      )}
    </Panel>
  )
}

interface StreamSweeperPanelProps {
  data?: StreamSweepStatus
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  onSweep: () => void
  sweepPending: boolean
}

export function StreamSweeperPanel({
  data,
  isPending,
  isError,
  error,
  onRetry,
  onSweep,
  sweepPending,
}: StreamSweeperPanelProps) {
  return (
    <WatcherStatusCard
      title="Stream Health / Sweeper"
      actionLabel="Run stream sweep"
      onAction={onSweep}
      actionPending={sweepPending}
      isPending={isPending || !data}
      isError={isError}
      error={error}
      errorTitle="Could not load stream sweeper status"
      onRetry={onRetry}
      isRunning={Boolean(data?.is_running)}
      hasResult={Boolean(data?.last_result)}
      enabled={data?.enabled}
      intervalMinutes={data?.interval_minutes}
      disabledBadgeText="Auto-sweep off"
      runningText="Checking playback URLs — polling every 4s…"
      lastStartedAt={data?.last_started_at}
      lastFinishedAt={data?.last_finished_at}
      badges={data?.sources.map((src) => <Badge key={src}>{sourceLabel(src)}</Badge>)}
    >
      {data?.last_result ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <MetricTile label="Checked" value={data.last_result.checked} />
          <MetricTile label="Dead" value={data.last_result.dead} tone={data.last_result.dead ? 'warn' : 'default'} />
          <MetricTile label="Refreshed" value={data.last_result.refreshed} tone={data.last_result.refreshed ? 'ok' : 'default'} />
          <MetricTile label="Failed" value={data.last_result.failed} tone={data.last_result.failed ? 'danger' : 'default'} />
        </div>
      ) : (
        <p className="text-xs text-fg-subtle">No completed stream sweep recorded yet.</p>
      )}
    </WatcherStatusCard>
  )
}

interface AutoCrawlPanelProps {
  data?: AutoCrawlStatus
  isPending: boolean
  isError: boolean
  error: unknown
  scraperRunning: boolean
  onRetry: () => void
  onRun: () => void
  runPending: boolean
}

export function AutoCrawlPanel({
  data,
  isPending,
  isError,
  error,
  scraperRunning,
  onRetry,
  onRun,
  runPending,
}: AutoCrawlPanelProps) {
  const flixkiss = data?.last_result?.flixkiss
  const fawesome = data?.last_result?.fawesome

  return (
    <WatcherStatusCard
      title="Auto-Crawl (FlixKiss)"
      actionLabel="Check FlixKiss now"
      onAction={onRun}
      actionPending={runPending}
      actionDisabled={scraperRunning}
      isPending={isPending || !data}
      isError={isError}
      error={error}
      errorTitle="Could not load auto-crawl status"
      onRetry={onRetry}
      isRunning={Boolean(data?.is_running)}
      hasResult={Boolean(data?.last_result)}
      enabled={data?.enabled}
      intervalMinutes={data?.interval_minutes}
      disabledBadgeText="Auto-crawl off"
      runningText="Scanning new movies — polling every 4s…"
      lastStartedAt={data?.last_started_at}
      lastFinishedAt={data?.last_finished_at}
      badges={
        data ? (
          <>
            {data.sources.map((src) => (
              <Badge key={src}>{sourceLabel(src)}</Badge>
            ))}
            <Badge>{data.flixkiss_pages} pages</Badge>
          </>
        ) : null
      }
    >
      {flixkiss ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <MetricTile label="Found" value={flixkiss.found} />
            <MetricTile label="Saved" value={flixkiss.saved} tone={flixkiss.saved ? 'ok' : 'default'} />
            <MetricTile label="No stream" value={flixkiss.no_stream} tone={flixkiss.no_stream ? 'warn' : 'default'} />
            <MetricTile label="Failed" value={flixkiss.failed} tone={flixkiss.failed ? 'danger' : 'default'} />
          </div>
          {fawesome ? (
            <p className="text-xs text-fg-subtle">
              Fawesome in cycle: {formatNumber(fawesome.new_stored ?? 0)} new stored,{' '}
              {formatNumber(fawesome.recheck_stored ?? 0)} rechecked stored
            </p>
          ) : null}
        </div>
      ) : data?.last_result ? (
        <p className="text-xs text-fg-subtle">Last auto-crawl cycle completed.</p>
      ) : (
        <p className="text-xs text-fg-subtle">No completed auto-crawl cycle recorded yet.</p>
      )}
    </WatcherStatusCard>
  )
}

interface FawesomeWatchPanelProps {
  data?: FawesomeWatchStatus
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  onRun: () => void
  runPending: boolean
}

export function FawesomeWatchPanel({
  data,
  isPending,
  isError,
  error,
  onRetry,
  onRun,
  runPending,
}: FawesomeWatchPanelProps) {
  const res = data?.last_result

  return (
    <WatcherStatusCard
      title="Fawesome Watch"
      actionLabel="Check Fawesome now"
      onAction={onRun}
      actionPending={runPending}
      isPending={isPending || !data}
      isError={isError}
      error={error}
      errorTitle="Could not load Fawesome watch status"
      onRetry={onRetry}
      isRunning={Boolean(data?.is_running)}
      hasResult={Boolean(res)}
      enabled={data?.enabled}
      intervalMinutes={data?.interval_minutes}
      disabledBadgeText="Auto-watch off"
      runningText="Checking Fawesome sitemaps — polling every 4s…"
      lastStartedAt={data?.last_started_at}
      lastFinishedAt={data?.last_finished_at}
    >
      {res?.error ? (
        <p role="alert" className="text-xs text-warn">
          Last run error: {res.error}
        </p>
      ) : res ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <MetricTile label="Listed" value={res.listed ?? 0} />
          <MetricTile label="New saved" value={`${formatNumber(res.new_stored ?? 0)}/${formatNumber(res.new ?? 0)}`} tone={res.new_stored ? 'ok' : 'default'} />
          <MetricTile label="Rechecked" value={`${formatNumber(res.recheck_stored ?? 0)}/${formatNumber(res.rechecked ?? 0)}`} />
          <MetricTile label="Failed" value={res.failed ?? 0} tone={res.failed ? 'danger' : 'default'} />
        </div>
      ) : (
        <p className="text-xs text-fg-subtle">No completed Fawesome watch run recorded yet.</p>
      )}
    </WatcherStatusCard>
  )
}

interface CatalogCoveragePanelProps {
  data?: NormalizedScrapeCount
  isPending: boolean
  isError: boolean
  error: unknown
  siteCountError?: unknown
  onRetry: () => void
}

export function CatalogCoveragePanel({
  data,
  isPending,
  isError,
  error,
  siteCountError,
  onRetry,
}: CatalogCoveragePanelProps) {
  const maxCategoryDb = data?.categories.length ? Math.max(...data.categories.map((c) => c.db)) : 0

  return (
    <Panel title="Catalog Sync Coverage">
      {isError ? (
        <ErrorState compact title="Could not load catalog counts" error={error} onRetry={onRetry} />
      ) : isPending || !data ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="space-y-5">
          {siteCountError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>Site counts unavailable right now; showing database counts only.</span>
              <Button size="sm" variant="ghost" onClick={onRetry}>
                Retry
              </Button>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-ink-850 p-3.5">
              <div className="flex items-center justify-between text-xs text-fg-subtle">
                <span>Total in DB</span>
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-white">{formatNumber(data.totalInDb)}</p>
              {data.withStream !== null ? (
                <p className="mt-1 text-xs text-fg-subtle">
                  {formatNumber(data.withStream)} playable
                  {data.withoutStream !== null ? ` · ${formatNumber(data.withoutStream)} without stream` : ''}
                </p>
              ) : null}
              {data.siteTotal !== null ? (
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-xs text-fg-muted">
                    <span>vs. {formatNumber(data.siteTotal)} on {data.siteName ?? 'site'}</span>
                    <span className="tabular-nums">
                      {data.siteTotal > 0 ? Math.min(100, Math.round((data.totalInDb / data.siteTotal) * 100)) : 0}%
                    </span>
                  </div>
                  <ProgressBar value={data.totalInDb} max={data.siteTotal} label="Total catalog coverage" barClass="bg-brand-500/90" />
                </div>
              ) : null}
            </div>

            <div className="rounded-lg bg-ink-850 p-3.5 sm:col-span-2">
              <p className="mb-2.5 text-xs font-medium text-fg-subtle">By source</p>
              {data.sources.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.sources.map((src) => {
                    const pct = src.site && src.site > 0 ? Math.min(100, Math.round((src.db / src.site) * 100)) : null
                    return (
                      <div key={src.key} className="space-y-1.5 rounded-md border border-ink-700/80 bg-ink-900/60 px-3 py-2.5">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="font-medium text-fg">{sourceLabel(src.key)}</span>
                          <span className="tabular-nums text-fg-muted">
                            {formatNumber(src.db)}
                            {src.site !== null ? ` / ${formatNumber(src.site)}` : ''}
                          </span>
                        </div>
                        {src.site !== null ? (
                          <div className="space-y-1">
                            <ProgressBar value={src.db} max={src.site} label={`${sourceLabel(src.key)} sync coverage`} barClass="bg-emerald-400" />
                            <p className="text-right text-[11px] tabular-nums text-fg-subtle">{pct ?? 0}% synced</p>
                          </div>
                        ) : src.withStream !== null && src.withStream !== undefined ? (
                          <p className="text-xs text-fg-subtle">{formatNumber(src.withStream)} playable</p>
                        ) : (
                          <p className="text-xs text-fg-subtle">In database</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-fg-subtle">No source counts available yet.</p>
              )}
            </div>
          </div>

          {data.categories.length ? (
            <div>
              <p className="mb-2.5 text-xs font-medium text-fg-subtle">Category breakdown (DB vs. site)</p>
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {data.categories.map((cat) => {
                  const max = cat.site ?? maxCategoryDb
                  const pct = cat.site && cat.site > 0 ? Math.min(100, Math.round((cat.db / cat.site) * 100)) : null
                  return (
                    <li key={cat.key} className="rounded-lg bg-ink-850 px-3 py-2.5">
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-fg">{categoryLabel(cat.key)}</span>
                        <span className="shrink-0 tabular-nums text-fg-muted">
                          {formatNumber(cat.db)}
                          {cat.site !== null ? ` / ${formatNumber(cat.site)}` : ''}
                          {pct !== null ? ` (${pct}%)` : ''}
                        </span>
                      </div>
                      <ProgressBar value={cat.db} max={max} label={`${categoryLabel(cat.key)} count`} barClass="bg-brand-500/80" />
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  )
}

function CrawlerCard({
  label,
  fileHint,
  entry,
  endpointUnavailable,
}: {
  label: string
  fileHint: string
  entry: CrawlerProgress | null
  endpointUnavailable: boolean
}) {
  if (endpointUnavailable) {
    return (
      <div className="rounded-lg border border-ink-700 bg-ink-850/70 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-fg">{label}</p>
          <Badge>Awaiting endpoint</Badge>
        </div>
        <p className="mt-2 text-xs text-fg-subtle">
          External CLI worker (<code className="font-mono">{fileHint}</code>). Live progress activates once backend exposes{' '}
          <code className="font-mono">GET /api/admin/crawls</code>.
        </p>
      </div>
    )
  }

  if (!entry) {
    return (
      <div className="rounded-lg border border-ink-700 bg-ink-850/70 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-fg">{label}</p>
          <Badge>Idle</Badge>
        </div>
        <p className="mt-2 text-xs text-fg-subtle">No CLI crawl state recorded yet.</p>
      </div>
    )
  }

  const pct = entry.total && entry.total > 0 ? Math.min(100, Math.round((entry.processed / entry.total) * 100)) : 0
  const badgeTone = entry.isRunning ? 'info' : entry.failed > 0 && entry.saved === 0 ? 'warn' : 'ok'
  const badgeText = entry.isRunning ? 'Running' : entry.status ?? 'Idle'

  return (
    <div className="space-y-3 rounded-lg border border-ink-700 bg-ink-850/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {entry.isRunning ? (
            <Spinner className="h-4 w-4 text-sky-300" />
          ) : (
            <Circle className="h-3.5 w-3.5 text-fg-subtle" aria-hidden="true" />
          )}
          <p className="text-sm font-semibold text-fg">{label}</p>
        </div>
        <Badge tone={badgeTone}>{badgeText}</Badge>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs text-fg-muted">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            {entry.total !== null
              ? `${formatNumber(entry.processed)} / ${formatNumber(entry.total)} processed`
              : `${formatNumber(entry.processed)} processed`}
          </span>
          {entry.total !== null ? <span className="tabular-nums">{pct}%</span> : null}
        </div>
        {entry.total !== null ? (
          <ProgressBar value={entry.processed} max={entry.total} label={`${label} progress`} />
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MetricTile label="Saved" value={entry.saved} tone={entry.saved ? 'ok' : 'default'} />
        <MetricTile label="No stream" value={entry.noStream} tone={entry.noStream ? 'warn' : 'default'} />
        <MetricTile label="Failed" value={entry.failed} tone={entry.failed ? 'danger' : 'default'} />
        <MetricTile
          label="Rate"
          value={entry.rate === null ? '—' : typeof entry.rate === 'number' ? String(entry.rate) : entry.rate}
        />
      </div>

      <p className="text-xs text-fg-subtle">
        Updated:{' '}
        <span title={formatDate(entry.updated, true)}>{formatRelative(entry.updated)}</span>
        {entry.etaHours !== null && entry.etaHours !== undefined && entry.etaHours > 0 ? (
          <span> · ETA ~{entry.etaHours}h</span>
        ) : null}
      </p>
    </div>
  )
}

interface BackgroundCrawlersPanelProps {
  data: NormalizedCrawls | null
  isPending: boolean
  isError: boolean
  error: unknown
  endpointUnavailable: boolean
  onRetry: () => void
}

export function BackgroundCrawlersPanel({
  data,
  isPending,
  isError,
  error,
  endpointUnavailable,
  onRetry,
}: BackgroundCrawlersPanelProps) {
  return (
    <Panel title="Background Crawlers (CLI Workers)">
      {isError && !endpointUnavailable ? (
        <ErrorState compact title="Could not load crawler progress" error={error} onRetry={onRetry} />
      ) : isPending && !endpointUnavailable && !data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <CrawlerCard
            label="FlixKiss Crawler"
            fileHint="data/crawl/flixkiss.json"
            entry={data?.flixkiss ?? null}
            endpointUnavailable={endpointUnavailable}
          />
          <CrawlerCard
            label="Fawesome Crawler"
            fileHint="data/crawl/movies.json"
            entry={data?.fawesome ?? null}
            endpointUnavailable={endpointUnavailable}
          />
        </div>
      )}
    </Panel>
  )
}
