import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query'
import { moviesApi } from '@/api/movies'
import { categoriesApi } from '@/api/categories'
import { adminCategoriesApi } from '@/api/admin'
import type { AdminMovieQuery, AuditQuery, CategoryMovieLink } from '@/types/admin'
import type { CategorySortField, MovieQuery, SortOrder } from '@/types/movie'

export const queryKeys = {
  // Public catalog. Everything public lives under ['movies'] or ['categories'] so one invalidation refreshes it.
  movies: (q: MovieQuery) => ['movies', 'list', q] as const,
  movie: (id: string) => ['movies', 'detail', id] as const,
  related: (id: string) => ['movies', 'related', id] as const,
  facets: ['movies', 'facets'] as const,
  home: ['movies', 'home'] as const,
  publicCategories: ['categories', 'list'] as const,
  publicCategory: (slug: string, q: object) => ['categories', 'detail', slug, q] as const,

  session: ['auth', 'session'] as const,
  sessions: ['auth', 'sessions'] as const,

  // Admin. RequireAdmin drops everything under ['admin'] when the session ends.
  stats: ['admin', 'stats'] as const,
  adminMovies: (q: AdminMovieQuery) => ['admin', 'movies', q] as const,
  adminMovie: (id: string) => ['admin', 'movie', id] as const,
  adminCategories: ['admin', 'categories'] as const,
  adminCategory: (id: number) => ['admin', 'category', id] as const,
  adminCategoryMovies: (id: number, tab: CategoryMovieLink, q: object) => ['admin', 'category', id, 'movies', tab, q] as const,
  audit: (q: AuditQuery) => ['admin', 'audit', q] as const,
  scraperStatus: ['admin', 'scraper-status'] as const,
  scrapeCount: ['admin', 'scrape-count'] as const,
  streamSweepStatus: ['admin', 'streams', 'status'] as const,
  autoCrawlStatus: ['admin', 'auto-crawl', 'status'] as const,
  fawesomeWatchStatus: ['admin', 'fawesome-watch', 'status'] as const,
  crawls: ['admin', 'crawls'] as const,
  subtitleJobs: (q: object) => ['admin', 'subtitle-jobs', q] as const,
  admins: ['admin', 'users'] as const,
}

/**
 * After an admin change to movies: refresh the admin lists/stats and everything public (home, lists, details,
 * category pages). Pass the movie id to also refresh its editor query.
 */
export function invalidateMovieData(qc: QueryClient, id?: string) {
  qc.invalidateQueries({ queryKey: ['admin', 'movies'] })
  qc.invalidateQueries({ queryKey: queryKeys.stats })
  qc.invalidateQueries({ queryKey: ['admin', 'category'] })
  qc.invalidateQueries({ queryKey: queryKeys.adminCategories })
  if (id) qc.invalidateQueries({ queryKey: queryKeys.adminMovie(id) })
  qc.invalidateQueries({ queryKey: ['movies'] })
  qc.invalidateQueries({ queryKey: ['categories'] })
}

/** After a change to categories (create/edit/reorder/members): admin category data, movie labels, public pages. */
export function invalidateCategoryData(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: queryKeys.adminCategories })
  qc.invalidateQueries({ queryKey: ['admin', 'category'] })
  qc.invalidateQueries({ queryKey: ['admin', 'movies'] })
  qc.invalidateQueries({ queryKey: ['admin', 'movie'] })
  qc.invalidateQueries({ queryKey: queryKeys.stats })
  qc.invalidateQueries({ queryKey: ['movies'] })
  qc.invalidateQueries({ queryKey: ['categories'] })
}

/** Paginated catalog query. The AbortSignal cancels obsolete requests (e.g. while typing a search). */
export function useMovies(query: MovieQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.movies(query),
    queryFn: ({ signal }) => moviesApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  })
}

export function useMovie(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.movie(id ?? ''),
    queryFn: ({ signal }) => moviesApi.get(id!, signal),
    enabled: Boolean(id),
  })
}

export function useRelatedMovies(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.related(id ?? ''),
    queryFn: ({ signal }) => moviesApi.related(id!, 12, signal),
    enabled: Boolean(id),
  })
}

/** The home page's banner and rows (ranked and de-duplicated by the backend). */
export function useHome(options: { staleTime?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.home,
    queryFn: ({ signal }) => moviesApi.home(signal),
    staleTime: options.staleTime ?? 2 * 60_000,
  })
}

export function useFacets() {
  return useQuery({
    queryKey: queryKeys.facets,
    queryFn: ({ signal }) => moviesApi.facets(signal),
    staleTime: 5 * 60_000,
  })
}

/** Public browse categories (active, with playable movies), in display order. */
export function usePublicCategories() {
  return useQuery({
    queryKey: queryKeys.publicCategories,
    queryFn: async ({ signal }) => (await categoriesApi.list(signal)).items,
    staleTime: 60_000,
  })
}

export function useCategoryPage(slug: string | undefined, q: { page: number; limit: number; sort: CategorySortField; order?: SortOrder }) {
  return useQuery({
    queryKey: queryKeys.publicCategory(slug ?? '', q),
    queryFn: ({ signal }) => categoriesApi.get(slug!, q, signal),
    enabled: Boolean(slug),
    placeholderData: keepPreviousData,
  })
}

/** Every category (inactive too), in display order. Shared by the category page, filters, bulk actions and the editor. */
export function useAdminCategories() {
  return useQuery({
    queryKey: queryKeys.adminCategories,
    queryFn: async ({ signal }) => (await adminCategoriesApi.list(signal)).items,
    staleTime: 30_000,
  })
}
