// Mirrors the admin/auth/scraper/subtitle schemas in app/schemas.py and app/routers/scraper.py.

import type { CastMember, CategoryLabel, Movie, MovieSortField, SortOrder } from './movie'

export interface AdminUser {
  id: number
  email: string
  display_name: string | null
  is_active: boolean
  is_superuser: boolean
  created_at: string | null
  last_login_at: string | null
}

export interface SessionResponse {
  admin: AdminUser
  expires_at: string | null
}

export interface CountByKey {
  key: string
  count: number
}

export interface ScraperError {
  tmdb_id?: string
  url?: string
  error: string
}

export interface ScraperState {
  is_running: boolean
  current_task: string
  scraped_count: number
  total_queued: number
  errors: ScraperError[]
  error_count?: number
  /** Optional extended telemetry if backend embeds external CLI crawler stats in /api/scrape/status. */
  crawls?: unknown
  crawlers?: unknown
}

export interface RecentMovie {
  tmdb_id: string
  title: string
  year: string
  source: string
  poster_url: string
  scraped_at: string | null
  has_stream: boolean
}

export interface AdminStats {
  total_movies: number
  with_stream: number
  without_stream: number
  by_source: CountByKey[]
  by_category: CountByKey[]
  top_genres: CountByKey[]
  recent_movies: RecentMovie[]
  subtitle_jobs: Record<string, number>
  generated_subtitles: number
  scraper: ScraperState
  admins: number
  /** Hidden by an admin -> ?status=inactive */
  inactive?: number
  /** Pinned to the home banner -> ?featured=true */
  featured?: number
  /** With admin-edited fields -> ?edited=true */
  edited?: number
  /** In no category -> ?uncategorized=true */
  uncategorized?: number
  /** Stream not found again -> ?has_stream=false */
  broken_streams?: number
  categories?: number
  active_categories?: number
}

// --- Movies (admin) ------------------------------------------------------------------

/** Fields an admin edit pins (kept on re-scrapes); `reset_fields` accepts exactly these. */
export const RESETTABLE_FIELDS = [
  'title', 'year', 'rating', 'runtime', 'description', 'genres', 'cast', 'poster_url', 'backdrop_url', 'logo_url',
] as const
export type ResettableField = (typeof RESETTABLE_FIELDS)[number]

export type CategoryLinkSource = 'auto' | 'manual' | 'excluded'

export interface AdminCategoryLink extends CategoryLabel {
  /** auto = matched the rules, manual = added by an admin, excluded = an admin took a rules match out. */
  source: CategoryLinkSource
  is_active: boolean
}

/** GET /api/admin/movies[/{id}]: the public Movie plus admin-only fields. */
export interface AdminMovie extends Movie {
  is_featured: boolean
  age_rating: string
  category_labels: CategoryLabel[]
  admin_notes: string
  edited_fields: string[]
  /** The source site's value of each edited field. */
  source_values: Record<string, unknown>
  category_links: AdminCategoryLink[]
  stream_failures: number
  check_issues: string[] | null
  checked_at: string | null
  tmdb_ref?: string | null
  tmdb_popularity?: number | null
  source_votes?: number | null
  source_rating?: number | null
}

export interface AdminMovieList {
  page: number
  limit: number
  total: number
  total_pages: number
  movies: AdminMovie[]
}

/** GET /api/admin/movies query. Every field optional; empty values are dropped from the URL. */
export interface AdminMovieQuery {
  page?: number
  limit?: number
  search?: string
  status?: 'active' | 'inactive' | 'all'
  source?: string
  has_stream?: boolean
  featured?: boolean
  edited?: boolean
  /** Category id or slug. */
  category?: string | number
  uncategorized?: boolean
  genre?: string
  /** Source tag (popular, anime, ...). */
  tag?: string
  min_year?: number
  max_year?: number
  sort?: MovieSortField
  order?: SortOrder
}

/** PATCH /api/admin/movies/{id}: send only the fields that change. Unknown fields are rejected (422). */
export interface MovieUpdate {
  title?: string
  year?: string
  rating?: string
  runtime?: string
  description?: string
  genres?: string[]
  /** Source tags: lowercase letters, digits, underscores. */
  categories?: string[]
  poster_url?: string
  backdrop_url?: string
  logo_url?: string
  cast?: CastMember[]
  is_active?: boolean
  is_featured?: boolean
  age_rating?: string
  admin_notes?: string
  m3u8_url?: string
  player_url?: string
  page_url?: string
  download_url?: string
  reset_fields?: ResettableField[]
}

export type ImageKind = 'poster' | 'backdrop' | 'logo'

export interface MovieBulkUpdate {
  ids: string[]
  is_active?: boolean
  is_featured?: boolean
  add_categories?: number[]
  remove_categories?: number[]
}

export interface MovieBulkResult {
  updated: number
  missing: string[]
  added?: number
  removed?: number
}

// --- Categories (admin) -----------------------------------------------------------------

export interface CategoryRules {
  genres: string[]
  tags: string[]
  title_keywords: string[]
  keywords: string[]
  min_year: number | null
  max_year: number | null
}

export interface Category {
  id: number
  slug: string
  name: string
  description: string
  icon: string
  color: string
  image_url: string
  sort_order: number
  /** false: hidden from the public API and from movie labels. */
  is_active: boolean
  /** A row on the home screen. */
  show_on_discover: boolean
  rules: CategoryRules
  /** auto + manual, any state */
  movie_count: number
  /** of those, active and playable (what viewers see) */
  public_count: number
  auto_count: number
  manual_count: number
  excluded_count: number
  created_at: string | null
  updated_at: string | null
}

/** POST body; PATCH takes the same fields, all optional. */
export interface CategoryCreate {
  name: string
  slug?: string
  description?: string
  icon?: string
  color?: string
  image_url?: string
  is_active?: boolean
  show_on_discover?: boolean
  rules?: CategoryRules
}
export type CategoryUpdate = Partial<CategoryCreate>

export interface CategoryPreview {
  matches: number
  sample: Array<{ tmdb_id: string; title: string; year?: string }>
}

export interface RecategorizeResult {
  categories: number
  movies: number
  added: number
  removed: number
}

export type CategoryMovieLink = 'members' | 'auto' | 'manual' | 'excluded' | 'all'

export interface AdminCategoryMovie {
  tmdb_id: string
  title: string
  year: string
  poster_url: string
  is_active: boolean
  playable: boolean
  /** The link: auto, manual or excluded. */
  source: CategoryLinkSource
}

export interface AdminCategoryMovies {
  page: number
  limit: number
  total: number
  total_pages: number
  items: AdminCategoryMovie[]
}

export interface CategoryMembersUpdate {
  add?: string[]
  remove?: string[]
}

// --- Account and audit ------------------------------------------------------------------

export interface AdminSessionInfo {
  id: number
  created_at: string | null
  expires_at: string | null
  ip_address: string | null
  user_agent: string | null
  /** This browser. */
  current: boolean
}

export interface AuditEntry {
  id: number
  at: string | null
  admin_id: number | null
  admin_email: string | null
  action: string
  /** e.g. movie:969681, category:9, admin:2 */
  target: string | null
  details: Record<string, unknown> | null
  ip_address: string | null
}

export interface AuditList {
  page: number
  limit: number
  total: number
  total_pages: number
  items: AuditEntry[]
  /** Actions present in the log, for a filter menu. */
  actions: string[]
}

export interface AuditQuery {
  page?: number
  limit?: number
  /** Prefix, e.g. "movie." */
  action?: string
  /** Substring, e.g. "movie:969681" */
  target?: string
  admin_id?: number
}

export interface AdminUserCreate {
  email: string
  password: string
  display_name?: string
  is_superuser: boolean
}

export interface AdminUserUpdate {
  display_name?: string
  is_active?: boolean
  is_superuser?: boolean
  password?: string
}

/** Catalog names accepted by POST /api/scrape/catalog (scraper_service.CATALOG_URLS). */
export const FLIXKISS_CATALOGS = [
  'popular', 'top_rated', 'now_playing', 'upcoming', 'trending', 'animation', 'anime', 'discover',
] as const

export interface CatalogScrapeRequest {
  category: string
  pages: number
  start_page: number
  limit: number
  skip_existing: boolean
  get_m3u8: boolean
}

export interface FawesomeScrapeRequest {
  limit: number
  offset: number
  only_with_stream: boolean
  skip_existing: boolean
}

export type SubtitleJobStatus = 'queued' | 'running' | 'completed' | 'failed'

export interface SubtitleJob {
  id: number
  batch_id: number | null
  movie_tmdb_id: string
  source: string
  language: string
  mode: string
  subtitle_format: string
  status: SubtitleJobStatus
  stage: string | null
  progress: number
  attempts: number
  error_code: string | null
  error_message: string | null
  whisper_model: string | null
  created_at: string | null
  started_at: string | null
  finished_at: string | null
}

export interface SubtitleJobList {
  page: number
  limit: number
  total: number
  jobs: SubtitleJob[]
}

export interface SubtitleJobCreate {
  source: 'flixkiss' | 'fawesome' | 'all'
  language: string
  mode?: 'auto' | 'transcribe' | 'translate'
  retry_failed: boolean
  movie_ids: string[]
  limit: number
  offset: number
}

export interface SubtitleBatchCreated {
  batch_id: number
  queued: number
  skipped: number
  skipped_details: Record<string, string>
  job_ids: number[]
}

export interface StreamSweepResult {
  checked: number
  dead: number
  refreshed: number
  failed: number
}

export interface StreamSweepStatus {
  is_running: boolean
  last_started_at: string | null
  last_finished_at: string | null
  last_result: StreamSweepResult | null
  enabled: boolean
  interval_minutes: number
  sources: string[]
}

export interface StreamSweepTriggerResponse {
  status?: string
  message?: string
}

export interface AutoCrawlFlixKissResult {
  found: number
  saved: number
  no_stream: number
  failed: number
}

export interface FawesomeWatchResult {
  listed?: number
  new?: number
  new_stored?: number
  rechecked?: number
  recheck_stored?: number
  failed?: number
  error?: string
}

export interface AutoCrawlStatus {
  is_running: boolean
  last_started_at: string | null
  last_finished_at: string | null
  last_result: {
    flixkiss?: AutoCrawlFlixKissResult
    fawesome?: FawesomeWatchResult
  } | null
  enabled: boolean
  interval_minutes: number
  sources: string[]
  flixkiss_pages: number
}

export interface FawesomeWatchStatus {
  is_running: boolean
  last_started_at: string | null
  last_finished_at: string | null
  last_result: FawesomeWatchResult | null
  enabled: boolean
  interval_minutes: number
}

export type RefreshStreamResponse =
  | Movie
  | {
      status?: string
      message?: string
      movie?: Movie
      m3u8_url?: string
    }

export interface SingleScrapeResponse {
  status: string
  message?: string
  tmdb_id?: string
  movie?: Partial<Movie>
}

export interface SourceSyncCount {
  key: string
  db: number
  site: number | null
  withStream?: number | null
}

export interface CategorySyncCount {
  key: string
  db: number
  site: number | null
  sitePages?: number | null
}

export interface NormalizedScrapeCount {
  totalInDb: number
  siteTotal: number | null
  siteName: string | null
  withStream: number | null
  withoutStream: number | null
  sources: SourceSyncCount[]
  categories: CategorySyncCount[]
}

export interface CrawlerProgress {
  key: 'flixkiss' | 'fawesome'
  label: string
  isRunning: boolean
  status: string | null
  processed: number
  total: number | null
  saved: number
  noStream: number
  failed: number
  rate: string | number | null
  etaHours?: number | null
  updated: string | null
}

export interface NormalizedCrawls {
  flixkiss: CrawlerProgress | null
  fawesome: CrawlerProgress | null
}
