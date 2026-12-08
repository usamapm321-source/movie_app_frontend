import { LONG_REQUEST_TIMEOUT_MS, request, upload, type UploadOptions } from './client'
import type { Movie } from '@/types/movie'
import type {
  AdminCategoryMovies, AdminMovie, AdminMovieList, AdminMovieQuery, AdminStats, AdminUser, AdminUserCreate,
  AdminUserUpdate, AuditList, AuditQuery, AutoCrawlStatus, CatalogScrapeRequest, Category, CategoryCreate,
  CategoryMembersUpdate, CategoryMovieLink, CategoryPreview, CategoryRules, CategoryUpdate, FawesomeScrapeRequest,
  FawesomeWatchStatus, ImageKind, MovieBulkResult, MovieBulkUpdate, MovieUpdate, RecategorizeResult,
  RefreshStreamResponse, ScraperState, SingleScrapeResponse, StreamSweepStatus, StreamSweepTriggerResponse,
  SubtitleBatchCreated, SubtitleJob, SubtitleJobCreate, SubtitleJobList,
} from '@/types/admin'

const moviePath = (id: string) => `/api/admin/movies/${encodeURIComponent(id)}`

/** /api/admin/movies (docs/API.md §8.3). Every call returns the full AdminMovie where the API does. */
export const adminMoviesApi = {
  list: (query: AdminMovieQuery, signal?: AbortSignal) =>
    request<AdminMovieList>('/api/admin/movies', { query: { ...query }, signal }),
  get: (id: string, signal?: AbortSignal) => request<AdminMovie>(moviePath(id), { signal }),
  /** Send only the fields that change (plus reset_fields). */
  update: (id: string, body: MovieUpdate) => request<AdminMovie>(moviePath(id), { method: 'PATCH', body }),
  setActive: (id: string, is_active: boolean) =>
    request<AdminMovie>(`${moviePath(id)}/status`, { method: 'PATCH', body: { is_active } }),
  uploadImage: (id: string, kind: ImageKind, file: Blob, opts?: UploadOptions) =>
    upload<AdminMovie>(`${moviePath(id)}/images/${kind}`, file, opts),
  /** reset = the source site's image again, remove = no image. */
  deleteImage: (id: string, kind: ImageKind, mode: 'reset' | 'remove') =>
    request<AdminMovie>(`${moviePath(id)}/images/${kind}`, { method: 'DELETE', query: { mode } }),
  /** The complete list; rules matches left out become excluded. */
  setCategories: (id: string, category_ids: number[]) =>
    request<AdminMovie>(`${moviePath(id)}/categories`, { method: 'PUT', body: { category_ids } }),
  resetCategories: (id: string) => request<AdminMovie>(`${moviePath(id)}/categories/reset`, { method: 'POST' }),
  bulk: (body: MovieBulkUpdate) => request<MovieBulkResult>('/api/admin/movies/bulk', { method: 'POST', body }),
  bulkDelete: (ids: string[]) =>
    request<MovieBulkResult>('/api/admin/movies/bulk-delete', { method: 'POST', body: { ids } }),
  remove: (id: string) => request<void>(moviePath(id), { method: 'DELETE' }),
  /** 10-40 s. 502 = no stream found at the source, 422 = this source can't be refreshed. */
  refreshStream: (id: string) =>
    request<AdminMovie>(`${moviePath(id)}/refresh-stream`, { method: 'POST', timeoutMs: LONG_REQUEST_TIMEOUT_MS }),
}

const categoryPath = (id: number) => `/api/admin/categories/${id}`

/** /api/admin/categories (docs/API.md §8.4). */
export const adminCategoriesApi = {
  list: (signal?: AbortSignal) => request<{ items: Category[] }>('/api/admin/categories', { signal }),
  get: (id: number, signal?: AbortSignal) => request<Category>(categoryPath(id), { signal }),
  create: (body: CategoryCreate) => request<Category>('/api/admin/categories', { method: 'POST', body }),
  update: (id: number, body: CategoryUpdate) => request<Category>(categoryPath(id), { method: 'PATCH', body }),
  remove: (id: number) => request<void>(categoryPath(id), { method: 'DELETE' }),
  /** First to last; categories left out keep their order after these. */
  reorder: (ids: number[]) =>
    request<{ items: Category[] }>('/api/admin/categories/reorder', { method: 'POST', body: { ids } }),
  preview: (rules: CategoryRules, signal?: AbortSignal) =>
    request<CategoryPreview>('/api/admin/categories/preview', { method: 'POST', body: rules, signal }),
  recategorize: () =>
    request<RecategorizeResult>('/api/admin/categories/recategorize', { method: 'POST', timeoutMs: LONG_REQUEST_TIMEOUT_MS }),
  uploadImage: (id: number, file: Blob, opts?: UploadOptions) => upload<Category>(`${categoryPath(id)}/image`, file, opts),
  removeImage: (id: number) => request<Category>(`${categoryPath(id)}/image`, { method: 'DELETE' }),
  movies: (
    id: number,
    query: { link?: CategoryMovieLink; search?: string; page?: number; limit?: number },
    signal?: AbortSignal,
  ) => request<AdminCategoryMovies>(`${categoryPath(id)}/movies`, { query: { ...query }, signal }),
  /** Removing an auto movie excludes it; unknown ids are ignored. */
  updateMovies: (id: number, body: CategoryMembersUpdate) =>
    request<{ added: number; removed: number }>(`${categoryPath(id)}/movies`, { method: 'POST', body }),
}

/** GET /api/admin/audit (docs/API.md §8.7). */
export const auditApi = {
  list: (query: AuditQuery, signal?: AbortSignal) => request<AuditList>('/api/admin/audit', { query: { ...query }, signal }),
}

export const adminApi = {
  stats: (signal?: AbortSignal) => request<AdminStats>('/api/admin/stats', { signal }),
  updateMovie: (id: string, body: MovieUpdate) =>
    request<Movie>(`/api/admin/movies/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  setMovieActive: (id: string, is_active: boolean) =>
    request<Movie>(`/api/admin/movies/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { is_active } }),
  refreshMovieStream: (id: string) =>
    request<RefreshStreamResponse>(`/api/admin/movies/${encodeURIComponent(id)}/refresh-stream`, {
      method: 'POST',
      timeoutMs: LONG_REQUEST_TIMEOUT_MS,
    }),
  deleteMovie: (id: string) => request<void>(`/api/admin/movies/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  streamStatus: (signal?: AbortSignal) => request<StreamSweepStatus>('/api/admin/streams/status', { signal }),
  triggerStreamSweep: () =>
    request<StreamSweepTriggerResponse | undefined>('/api/admin/streams/sweep', { method: 'POST' }),
  autoCrawlStatus: (signal?: AbortSignal) => request<AutoCrawlStatus>('/api/admin/auto-crawl/status', { signal }),
  triggerAutoCrawl: () =>
    request<StreamSweepTriggerResponse | undefined>('/api/admin/auto-crawl/run', { method: 'POST' }),
  fawesomeWatchStatus: (signal?: AbortSignal) =>
    request<FawesomeWatchStatus>('/api/admin/fawesome/watch/status', { signal }),
  triggerFawesomeWatch: () =>
    request<StreamSweepTriggerResponse | undefined>('/api/admin/fawesome/watch', { method: 'POST' }),
  crawls: (signal?: AbortSignal) => request<unknown>('/api/admin/crawls', { signal }),

  users: (signal?: AbortSignal) => request<AdminUser[]>('/api/admin/users', { signal }),
  createUser: (body: AdminUserCreate) => request<AdminUser>('/api/admin/users', { method: 'POST', body }),
  updateUser: (id: number, body: AdminUserUpdate) => request<AdminUser>(`/api/admin/users/${id}`, { method: 'PATCH', body }),
  /** 409 for your own account. */
  deleteUser: (id: number) => request<void>(`/api/admin/users/${id}`, { method: 'DELETE' }),
}

// Pre-existing scraper endpoints (app/routers/scraper.py)
export const scraperApi = {
  status: (signal?: AbortSignal) => request<ScraperState>('/api/scrape/status', { signal }),
  count: (signal?: AbortSignal) => request<unknown>('/api/scrape/count', { signal }),
  catalog: (body: CatalogScrapeRequest) =>
    request<{ status: string; queued_movies: number; category: string; message: string }>('/api/scrape/catalog', {
      method: 'POST',
      body,
      timeoutMs: LONG_REQUEST_TIMEOUT_MS,
    }),
  movie: (tmdbId: string, asyncMode = true) =>
    request<SingleScrapeResponse>(`/api/scrape/movie/${encodeURIComponent(tmdbId)}`, {
      method: 'POST',
      query: { async_mode: asyncMode },
      timeoutMs: LONG_REQUEST_TIMEOUT_MS,
    }),
  fawesomeCatalog: (body: FawesomeScrapeRequest) =>
    request<{ status: string; movies_on_site: number; queued_movies: number; candidates_to_scan: number; message: string }>(
      '/api/scrape/fawesome/catalog',
      { method: 'POST', body, timeoutMs: LONG_REQUEST_TIMEOUT_MS },
    ),
  fawesomeMovie: (id: string) =>
    request<SingleScrapeResponse>(`/api/scrape/fawesome/movie/${encodeURIComponent(id)}`, {
      method: 'POST',
      timeoutMs: LONG_REQUEST_TIMEOUT_MS,
    }),
}

// Pre-existing subtitle generation endpoints (app/routers/subtitle_jobs.py)
export interface SubtitleJobQuery {
  page?: number
  limit?: number
  status?: string
  source?: string
  language?: string
  movie_id?: string
}

export const subtitleJobsApi = {
  list: (query: SubtitleJobQuery, signal?: AbortSignal) =>
    request<SubtitleJobList>('/api/subtitle-jobs', { query: { ...query }, signal }),
  create: (body: SubtitleJobCreate) => request<SubtitleBatchCreated>('/api/subtitle-jobs', { method: 'POST', body }),
  retry: (id: number) => request<SubtitleJob>(`/api/subtitle-jobs/${id}/retry`, { method: 'POST' }),
}
