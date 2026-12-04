import { LONG_REQUEST_TIMEOUT_MS, request } from './client'
import type { Movie } from '@/types/movie'
import type {
  AdminStats, AdminUser, AdminUserCreate, AdminUserUpdate, AutoCrawlStatus, CatalogScrapeRequest,
  FawesomeScrapeRequest, FawesomeWatchStatus, MovieUpdate, RefreshStreamResponse, ScraperState,
  SingleScrapeResponse, StreamSweepStatus, StreamSweepTriggerResponse, SubtitleBatchCreated,
  SubtitleJob, SubtitleJobCreate, SubtitleJobList,
} from '@/types/admin'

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
