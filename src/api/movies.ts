import { request } from './client'
import type { HomePageData, Movie, MovieFacets, MovieList, MovieQuery } from '@/types/movie'

export const moviesApi = {
  list: (query: MovieQuery, signal?: AbortSignal) => request<MovieList>('/api/movies', { query: { ...query }, signal }),
  get: (id: string, signal?: AbortSignal) => request<Movie>(`/api/movies/${encodeURIComponent(id)}`, { signal }),
  related: (id: string, limit = 12, signal?: AbortSignal) =>
    request<Movie[]>(`/api/movies/${encodeURIComponent(id)}/related`, { query: { limit }, signal }),
  facets: (signal?: AbortSignal) => request<MovieFacets>('/api/movies/facets', { signal }),
  home: (signal?: AbortSignal) => request<HomePageData>('/api/movies/home', { signal }),
  /** Counts a play (feeds the trending and popular sorts). The server ignores repeats from one viewer per day. */
  recordView: (id: string) =>
    request<void>(`/api/movies/${encodeURIComponent(id)}/view`, { method: 'POST', query: { viewer: viewerId() } }),
}

const VIEWER_KEY = 'cinewave_viewer'

/** A random ID kept on this device, so the server can tell viewers apart behind a shared proxy. */
function viewerId(): string {
  try {
    let id = localStorage.getItem(VIEWER_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(VIEWER_KEY, id)
    }
    return id
  } catch {
    return '' // storage blocked: the server falls back to the client address
  }
}
