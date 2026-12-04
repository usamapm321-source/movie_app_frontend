import type {
  AdminStats,
  CategorySyncCount,
  CrawlerProgress,
  NormalizedCrawls,
  NormalizedScrapeCount,
  RefreshStreamResponse,
  SourceSyncCount,
} from '@/types/admin'
import type { Movie } from '@/types/movie'

type UnknownRecord = Record<string, unknown>

function isRecord(v: unknown): v is UnknownRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function positiveOrNull(v: number | null): number | null {
  return v !== null && v > 0 ? v : null
}

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

function normalizeCategoryKey(key: string): string {
  const lower = key.trim().toLowerCase()
  return lower === 'anime_movies' ? 'anime' : lower
}

function extractEntryNumbers(v: unknown): {
  db: number | null
  site: number | null
  withStream: number | null
  sitePages: number | null
} {
  const direct = asNum(v)
  if (direct !== null) return { db: direct, site: null, withStream: null, sitePages: null }
  if (!isRecord(v)) return { db: null, site: null, withStream: null, sitePages: null }
  return {
    db: asNum(v.db) ?? asNum(v.in_db) ?? asNum(v.db_count) ?? asNum(v.count) ?? asNum(v.total_in_db) ?? asNum(v.total),
    site:
      asNum(v.site) ??
      asNum(v.on_site) ??
      asNum(v.site_count) ??
      asNum(v.total_on_site) ??
      asNum(v.site_total) ??
      asNum(v.total_movies),
    withStream: asNum(v.with_stream),
    sitePages: asNum(v.total_pages),
  }
}

function collectSiteMap(bucket: unknown, keyFields: string[], normalizeKey = (k: string) => k): Map<string, { site: number; pages: number | null }> {
  const map = new Map<string, { site: number; pages: number | null }>()
  if (Array.isArray(bucket)) {
    for (const item of bucket) {
      if (!isRecord(item)) continue
      const rawKey = keyFields.map((f) => asStr(item[f])).find(Boolean)
      const val =
        asNum(item.site) ??
        asNum(item.on_site) ??
        asNum(item.site_count) ??
        asNum(item.total_movies) ??
        asNum(item.count) ??
        asNum(item.total)
      if (rawKey && val !== null) map.set(normalizeKey(rawKey), { site: val, pages: asNum(item.total_pages) })
    }
    return map
  }
  if (isRecord(bucket)) {
    for (const [rawKey, val] of Object.entries(bucket)) {
      const nums = extractEntryNumbers(val)
      const site = nums.site ?? nums.db
      if (site !== null) map.set(normalizeKey(rawKey), { site, pages: nums.sitePages })
    }
  }
  return map
}

function collectCountRows(
  bucket: unknown,
  siteBucket: unknown,
  keyFields: string[],
  normalizeKey = (k: string) => k,
): Array<{ key: string; db: number; site: number | null; withStream: number | null; sitePages: number | null }> {
  const rows = new Map<string, { db: number; site: number | null; withStream: number | null; sitePages: number | null }>()
  const siteMap = collectSiteMap(siteBucket, keyFields, normalizeKey)

  if (Array.isArray(bucket)) {
    for (const item of bucket) {
      if (!isRecord(item)) continue
      const rawKey = keyFields.map((f) => asStr(item[f])).find(Boolean)
      if (!rawKey) continue
      const key = normalizeKey(rawKey)
      const nums = extractEntryNumbers(item)
      const siteEntry = siteMap.get(key)
      rows.set(key, {
        db: nums.db ?? 0,
        site: nums.site ?? siteEntry?.site ?? null,
        withStream: nums.withStream,
        sitePages: nums.sitePages ?? siteEntry?.pages ?? null,
      })
    }
  } else if (isRecord(bucket)) {
    for (const [rawKey, val] of Object.entries(bucket)) {
      const key = normalizeKey(rawKey)
      const nums = extractEntryNumbers(val)
      if (nums.db === null && nums.site === null) continue
      const siteEntry = siteMap.get(key)
      rows.set(key, {
        db: nums.db ?? 0,
        site: nums.site ?? siteEntry?.site ?? null,
        withStream: nums.withStream,
        sitePages: nums.sitePages ?? siteEntry?.pages ?? null,
      })
    }
  }

  for (const [key, siteEntry] of siteMap) {
    const existing = rows.get(key)
    if (existing) {
      if (existing.site === null) existing.site = siteEntry.site
      if (existing.sitePages === null) existing.sitePages = siteEntry.pages
    } else if (key !== 'total' && key !== 'total_movies') {
      rows.set(key, { db: 0, site: siteEntry.site, withStream: null, sitePages: siteEntry.pages })
    }
  }

  return Array.from(rows, ([key, vals]) => ({ key, ...vals }))
}

function isSiteCategoryShape(categories: unknown): boolean {
  if (!isRecord(categories)) return false
  return Object.values(categories).some((v) => isRecord(v) && 'total_movies' in v)
}

/**
 * Normalizes GET /api/scrape/count (MovieCountResponse) together with GET /api/admin/stats
 * so DB totals, per-source counts, and FlixKiss site category counts align accurately.
 */
export function normalizeScrapeCount(raw: unknown, stats?: AdminStats): NormalizedScrapeCount {
  const r = isRecord(raw) ? raw : {}
  const databaseObj = isRecord(r.database) ? r.database : null
  const dbObj = isRecord(r.db) ? r.db : isRecord(r.db_counts) ? r.db_counts : null
  const siteObj = isRecord(r.site) ? r.site : isRecord(r.site_counts) ? r.site_counts : null
  const siteName = asStr(r.site_name)

  // Sources: prefer explicit count breakdown if provided, otherwise fall back to /api/admin/stats.by_source
  const sourceBucket = r.by_source ?? r.sources ?? dbObj?.by_source ?? dbObj?.sources ?? stats?.by_source
  const siteSourceFallback: UnknownRecord = {}
  const fawesomeSite = positiveOrNull(asNum(r.fawesome_on_site) ?? asNum(r.movies_on_site))
  const flixkissSite = positiveOrNull(asNum(r.flixkiss_on_site) ?? asNum(r.total_movies_on_site))
  if (fawesomeSite !== null) siteSourceFallback.fawesome = fawesomeSite
  if (flixkissSite !== null && (siteName === null || siteName.toLowerCase() === 'flixkiss')) {
    siteSourceFallback.flixkiss = flixkissSite
  }

  const siteSourceBucket =
    siteObj?.by_source ??
    siteObj?.sources ??
    r.site_sources ??
    (siteObj && !('by_source' in siteObj) && !('sources' in siteObj) ? siteObj : undefined) ??
    (Object.keys(siteSourceFallback).length ? siteSourceFallback : undefined)

  let sources: SourceSyncCount[] = collectCountRows(sourceBucket, siteSourceBucket, ['key', 'source', 'name']).map(
    (row) => ({ ...row, site: positiveOrNull(row.site) }),
  )

  if (!sources.length) {
    const fallbackSources: SourceSyncCount[] = []
    for (const src of ['flixkiss', 'fawesome']) {
      if (src in r) {
        const nums = extractEntryNumbers(r[src])
        if (nums.db !== null || nums.site !== null) {
          fallbackSources.push({
            key: src,
            db: nums.db ?? 0,
            site: positiveOrNull(nums.site ?? (siteObj ? asNum(siteObj[src]) : null)),
            withStream: nums.withStream,
          })
        }
      }
    }
    sources = fallbackSources
  }

  // In MovieCountResponse (app/schemas.py), `raw.categories` holds FlixKiss SITE counts ({ total_movies, total_pages }),
  // whereas DB category counts come from `stats.by_category` (or `raw.by_category`).
  const rawCategoriesAreSite = 'total_movies_on_site' in r || isSiteCategoryShape(r.categories)
  const dbCatBucket =
    r.by_category ??
    dbObj?.by_category ??
    dbObj?.categories ??
    (rawCategoriesAreSite ? undefined : r.categories) ??
    stats?.by_category
  const siteCatBucket =
    siteObj?.by_category ??
    siteObj?.categories ??
    r.site_categories ??
    (rawCategoriesAreSite ? r.categories : undefined)

  const categories: CategorySyncCount[] = collectCountRows(
    dbCatBucket,
    siteCatBucket,
    ['key', 'category', 'name'],
    normalizeCategoryKey,
  )
    .map(({ key, db, site, sitePages }) => ({ key, db, site: positiveOrNull(site), sitePages }))
    .sort((a, b) => b.db - a.db || (b.site ?? 0) - (a.site ?? 0))

  const totalInDb =
    asNum(databaseObj?.total_scraped) ??
    asNum(r.total_in_db) ??
    asNum(r.total_movies) ??
    asNum(r.db_total) ??
    asNum(r.total) ??
    asNum(dbObj?.total_in_db) ??
    asNum(dbObj?.total_movies) ??
    asNum(dbObj?.total) ??
    stats?.total_movies ??
    sources.reduce((sum, s) => sum + s.db, 0)

  const explicitSiteTotal = positiveOrNull(
    asNum(r.total_movies_on_site) ??
      asNum(r.total_on_site) ??
      asNum(r.site_total) ??
      asNum(r.movies_on_site) ??
      asNum(siteObj?.total_on_site) ??
      asNum(siteObj?.total_movies) ??
      asNum(siteObj?.total),
  )

  const hasAnySourceSite = sources.some((s) => s.site !== null)
  const siteTotal = explicitSiteTotal ?? (hasAnySourceSite ? sources.reduce((sum, s) => sum + (s.site ?? 0), 0) : null)

  return {
    totalInDb,
    siteTotal,
    siteName: siteName ?? (explicitSiteTotal !== null && flixkissSite === explicitSiteTotal ? 'FlixKiss' : null),
    withStream: asNum(databaseObj?.with_stream_ready) ?? asNum(r.with_stream) ?? asNum(dbObj?.with_stream) ?? stats?.with_stream ?? null,
    withoutStream: asNum(databaseObj?.pending_streams) ?? asNum(r.without_stream) ?? asNum(dbObj?.without_stream) ?? stats?.without_stream ?? null,
    sources,
    categories,
  }
}

const CRAWLER_LABELS: Record<'flixkiss' | 'fawesome', string> = {
  flixkiss: 'FlixKiss Crawler',
  fawesome: 'Fawesome Crawler',
}

function parseCrawlTimestamp(ts: string): number {
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(ts) ? ts.replace(' ', 'T') : ts
  return Date.parse(iso)
}

function formatPerSecRate(raw: UnknownRecord): string | number | null {
  const direct =
    asStr(raw.rate) ??
    asNum(raw.rate) ??
    asStr(raw.rate_per_min) ??
    asNum(raw.rate_per_min) ??
    asNum(raw.items_per_min)
  if (direct !== null) return direct
  const moviesPerSec = asNum(raw.movies_per_sec)
  if (moviesPerSec !== null) return `${moviesPerSec}/s`
  const pagesPerSec = asNum(raw.pages_per_sec)
  if (pagesPerSec !== null) return `${pagesPerSec}/s`
  return null
}

function normalizeCrawlerEntry(key: 'flixkiss' | 'fawesome', raw: unknown, now: number): CrawlerProgress | null {
  if (!isRecord(raw)) return null

  const processed = asNum(raw.processed) ?? asNum(raw.done) ?? asNum(raw.completed) ?? asNum(raw.scanned) ?? 0
  const total =
    asNum(raw.total) ??
    asNum(raw.total_items) ??
    asNum(raw.total_queued) ??
    asNum(raw.candidates) ??
    asNum(raw.queued_so_far) ??
    asNum(raw.to_scan)
  const saved = asNum(raw.saved) ?? asNum(raw.scraped) ?? asNum(raw.inserted) ?? 0
  const noStream = asNum(raw.no_stream) ?? asNum(raw.skipped_no_stream) ?? 0
  const failed = asNum(raw.failed) ?? asNum(raw.errors) ?? asNum(raw.error_count) ?? 0
  const rate = formatPerSecRate(raw)
  const etaHours = asNum(raw.eta_hours)
  const updated = asStr(raw.updated) ?? asStr(raw.updated_at) ?? asStr(raw.last_updated)
  const status = asStr(raw.status)

  let isRunning = false
  if (typeof raw.is_running === 'boolean') isRunning = raw.is_running
  else if (typeof raw.running === 'boolean') isRunning = raw.running
  else if (typeof raw.active === 'boolean') isRunning = raw.active
  else if (status) isRunning = ['running', 'in_progress', 'active'].includes(status.toLowerCase())
  else if (updated) {
    const ts = parseCrawlTimestamp(updated)
    if (!Number.isNaN(ts) && now - ts < 120_000 && (total === null || processed < total)) {
      isRunning = true
    }
  }

  return {
    key,
    label: CRAWLER_LABELS[key],
    isRunning,
    status,
    processed,
    total,
    saved,
    noStream,
    failed,
    rate,
    etaHours,
    updated,
  }
}

/**
 * Extracts FlixKiss and Fawesome external CLI crawler progress from /api/admin/crawls
 * or an extended /api/scrape/status payload. Returns null when no crawler container exists.
 */
export function normalizeCrawls(raw: unknown, now = Date.now()): NormalizedCrawls | null {
  if (raw === null || raw === undefined) return null

  let container: unknown = raw
  if (isRecord(raw)) {
    if ('crawls' in raw && raw.crawls !== undefined) container = raw.crawls
    else if ('crawlers' in raw && raw.crawlers !== undefined) container = raw.crawlers
  }

  if (Array.isArray(container)) {
    let flixkiss: CrawlerProgress | null = null
    let fawesome: CrawlerProgress | null = null
    for (const item of container) {
      if (!isRecord(item)) continue
      const id = (asStr(item.source) ?? asStr(item.name) ?? asStr(item.key) ?? asStr(item.id) ?? '').toLowerCase()
      if (id.includes('flixkiss')) flixkiss = normalizeCrawlerEntry('flixkiss', item, now)
      else if (id.includes('fawesome') || id === 'movies') fawesome = normalizeCrawlerEntry('fawesome', item, now)
    }
    return { flixkiss, fawesome }
  }

  if (!isRecord(container)) return null
  const hasKnownKey = ['flixkiss', 'fawesome', 'movies'].some((k) => k in container)
  if (!hasKnownKey) return null

  return {
    flixkiss: normalizeCrawlerEntry('flixkiss', container.flixkiss, now),
    fawesome: normalizeCrawlerEntry('fawesome', container.fawesome ?? container.movies, now),
  }
}

/**
 * Merges a POST /api/admin/movies/{id}/refresh-stream response into the cached Movie record.
 */
export function applyRefreshStreamResponse(prev: Movie | undefined, res: RefreshStreamResponse): Movie | undefined {
  if (!res || typeof res !== 'object') return prev
  if ('tmdb_id' in res) return res as Movie
  if ('movie' in res && res.movie) return res.movie
  if ('m3u8_url' in res && typeof res.m3u8_url === 'string' && prev) {
    return { ...prev, m3u8_url: res.m3u8_url }
  }
  return prev
}
