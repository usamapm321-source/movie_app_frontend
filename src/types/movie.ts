// Mirrors app/schemas.py (MovieResponse, MovieListResponse, MovieFacetsResponse). Field names are the API's.

export type MovieSource = 'flixkiss' | 'fawesome' | (string & {})

export interface CastMember {
  name?: string
  role?: string
  photo?: string
}

export interface SubtitleTrack {
  language?: string
  language_code?: string
  url: string
  source_url?: string
  auto_generated?: boolean
  generated?: boolean
}

export interface AudioTrack {
  language: string
  language_code: string
  flag?: string
  server?: string
  is_default: boolean
  play_url: string
  proxied_stream_url: string
}

/** A browse category the movie belongs to (GET /api/movies* `category_labels`, home `rows[].category`). */
export interface CategoryLabel {
  id: number
  slug: string
  name: string
  /** An emoji, "" if none. */
  icon: string
  /** Hex colour, "" if none. */
  color: string
}

export interface Movie {
  /** Primary key. A TMDB id for FlixKiss rows, the Fawesome id for Fawesome rows. */
  tmdb_id: string
  source: MovieSource
  title: string
  year: string
  rating: string
  runtime: string
  genres: string[]
  categories: string[]
  description: string
  cast: CastMember[]
  poster_url: string
  backdrop_url: string
  logo_url: string
  page_url: string
  m3u8_url: string
  player_url: string
  download_url: string
  subtitles: SubtitleTrack[]
  audio_tracks?: AudioTrack[]
  /** Admin switch: inactive movies are hidden from the public site. */
  is_active: boolean
  /** Pinned to the home banner by an admin. */
  is_featured?: boolean
  /** Set by an admin, e.g. "PG-13"; "" when not set. */
  age_rating?: string
  /** Browse categories, in display order. */
  category_labels?: CategoryLabel[]
  proxied_stream_url: string
  direct_play_url: string
  /** false: the stream is broken and the source has none either (such movies are left out of public lists). */
  stream_ok: boolean | null
  /** Plays in this app. */
  views: number
  /** 0-100, all-time popularity (audience size, rating, plays); null until scored. */
  popularity_score: number | null
  /** 0-100, popular right now (TMDB buzz, recent plays, new release); null until scored. */
  trending_score: number | null
  scraped_at: string | null
  updated_at: string | null
}

export interface MovieList {
  page: number
  limit: number
  total: number
  total_pages: number
  movies: Movie[]
}

/** GET /api/movies/home: banner and rows, built by the backend so no movie appears twice on the page. */
export interface HomeRow {
  key: string
  title: string
  /** "See all" link: /browse?... for ranked rows, /category/{slug} for category rows. */
  href: string
  /** ranked (the first four rows), category; tag / genre only on a server without categories. */
  type?: 'ranked' | 'category' | 'tag' | 'genre' | (string & {})
  category?: CategoryLabel | null
  movies: Movie[]
}

/** GET /api/categories items. */
export interface PublicCategory extends CategoryLabel {
  description: string
  /** Uploaded cover (WebP), "" if none: fall back to colour + icon. */
  image_url: string
  sort_order: number
  show_on_discover: boolean
  /** Playable movies in it. */
  movie_count: number
}

export type CategorySortField = 'trending' | 'popular' | 'scraped_at' | 'title' | 'year' | 'rating'

/** GET /api/categories/{slug} */
export interface CategoryMoviesPage {
  category: PublicCategory
  page: number
  limit: number
  total: number
  total_pages: number
  movies: Movie[]
}

export interface HomePageData {
  featured: Movie[]
  rows: HomeRow[]
}

export interface FacetItem {
  name: string
  count: number
}

export interface MovieFacets {
  total: number
  sources: FacetItem[]
  categories: FacetItem[]
  genres: FacetItem[]
}

/** trending / popular: automatic scores computed by the backend (re-taken every 24 hours, fixed in between), best first with order=desc. */
// relevance: best search match first (exact title, title contains it, description only), then trending
export type MovieSortField = 'relevance' | 'trending' | 'popular' | 'scraped_at' | 'updated_at' | 'title' | 'year' | 'rating'
export type SortOrder = 'asc' | 'desc'

export interface MovieQuery {
  page?: number
  limit?: number
  search?: string
  category?: string
  genre?: string
  source?: string
  has_stream?: boolean
  /** Honoured for admin sessions only; the default (and every public caller) is active movies only. */
  status?: 'active' | 'inactive' | 'all'
  sort?: MovieSortField
  order?: SortOrder
  /** Released in or after / in or before this year. */
  min_year?: number
  max_year?: number
}
