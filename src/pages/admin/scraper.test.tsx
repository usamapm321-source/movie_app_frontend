import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ScraperPage } from './ScraperPage'
import { MovieEditPage } from './MovieEditPage'
import { MoviePage } from '@/pages/MoviePage'
import { makeAdminMovie, makeMovie, mockFetch, renderRoutes } from '@/test/utils'

const idleScraper = {
  is_running: false,
  current_task: 'Idle',
  scraped_count: 0,
  total_queued: 0,
  errors: [],
}

const sampleCounts = {
  status: 'success',
  site_name: 'FlixKiss',
  total_movies_on_site: 1000,
  total_catalog_pages: 50,
  categories: {
    popular: { category: 'popular', total_movies: 500, total_pages: 25 },
    top_rated: { category: 'top_rated', total_movies: 400, total_pages: 20 },
  },
  database: {
    total_scraped: 1240,
    with_stream_ready: 1100,
    pending_streams: 140,
  },
}

const sampleStats = {
  total_movies: 1240,
  with_stream: 1100,
  without_stream: 140,
  by_source: [
    { key: 'flixkiss', count: 440 },
    { key: 'fawesome', count: 800 },
  ],
  by_category: [
    { key: 'popular', count: 320 },
    { key: 'top_rated', count: 210 },
  ],
  top_genres: [],
  recent_movies: [],
  subtitle_jobs: {},
  generated_subtitles: 0,
  scraper: idleScraper,
  admins: 1,
}

const sampleStreamStatus = {
  is_running: false,
  last_started_at: '2026-12-03T09:00:00Z',
  last_finished_at: '2026-12-03T09:05:00Z',
  last_result: { checked: 100, dead: 6, refreshed: 5, failed: 1 },
  enabled: true,
  interval_minutes: 60,
  sources: ['flixkiss', 'fawesome'],
}

const sampleAutoCrawlStatus = {
  is_running: false,
  last_started_at: '2026-12-03T09:10:00Z',
  last_finished_at: '2026-12-03T09:12:00Z',
  last_result: { flixkiss: { found: 12, saved: 9, no_stream: 2, failed: 1 } },
  enabled: true,
  interval_minutes: 15,
  sources: ['flixkiss'],
  flixkiss_pages: 3,
}

const sampleFawesomeWatchStatus = {
  is_running: false,
  last_started_at: '2026-12-03T09:00:00Z',
  last_finished_at: '2026-12-03T09:04:00Z',
  last_result: { listed: 58000, new: 14, new_stored: 11, rechecked: 20, recheck_stored: 2, failed: 0 },
  enabled: true,
  interval_minutes: 60,
}

function defaultScraperResponse(url: URL) {
  if (url.pathname === '/api/scrape/status') return { status: 200, body: idleScraper }
  if (url.pathname === '/api/admin/streams/status') return { status: 200, body: sampleStreamStatus }
  if (url.pathname === '/api/admin/auto-crawl/status') return { status: 200, body: sampleAutoCrawlStatus }
  if (url.pathname === '/api/admin/fawesome/watch/status') return { status: 200, body: sampleFawesomeWatchStatus }
  if (url.pathname === '/api/scrape/count') return { status: 200, body: sampleCounts }
  if (url.pathname === '/api/admin/stats') return { status: 200, body: sampleStats }
  if (url.pathname === '/api/admin/crawls') return { status: 404, body: { detail: 'Not Found' } }
  return undefined
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ScraperPage', () => {
  it('renders stream sweeper, auto-crawl, fawesome watch, coverage counts, and crawler cards', async () => {
    mockFetch((url) => {
      if (url.pathname === '/api/admin/crawls') {
        return {
          status: 200,
          body: {
            flixkiss: {
              is_running: true,
              processed: 250,
              queued_so_far: 1000,
              saved: 200,
              no_stream: 40,
              failed: 10,
              movies_per_sec: 1.5,
              updated: '2026-12-03 10:15:00',
            },
            fawesome: {
              status: 'idle',
              scanned: 800,
              to_scan: 3500,
              saved: 750,
              no_stream: 45,
              failed: 5,
              pages_per_sec: 2.5,
              updated: '2026-12-03 10:10:00',
            },
          },
        }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    expect(await screen.findByText('Auto every 15m')).toBeInTheDocument()
    expect(screen.getAllByText('Auto every 60m')).toHaveLength(2)
    expect(screen.getByText('100')).toBeInTheDocument()
    expect(screen.getByText('58,000')).toBeInTheDocument()
    expect(screen.getByText('11/14')).toBeInTheDocument()

    expect(await screen.findByText('1,240')).toBeInTheDocument()
    expect(screen.getByText(/vs\. 1,000 on FlixKiss/)).toBeInTheDocument()
    expect(screen.getByText('440 / 1,000')).toBeInTheDocument()
    expect(screen.getByText('800')).toBeInTheDocument()
    const coverageSection = screen.getByText('Catalog Sync Coverage').closest('section')!
    expect(within(coverageSection).getByText('Popular')).toBeInTheDocument()
    expect(within(coverageSection).getByText('320 / 500 (64%)')).toBeInTheDocument()
    expect(within(coverageSection).getByText('Top Rated')).toBeInTheDocument()
    expect(within(coverageSection).getByText('210 / 400 (53%)')).toBeInTheDocument()

    expect(await screen.findByText('250 / 1,000 processed')).toBeInTheDocument()
    expect(screen.getByText('FlixKiss Crawler')).toBeInTheDocument()
    expect(screen.getByText('Fawesome Crawler')).toBeInTheDocument()
    expect(screen.getByText('1.5/s')).toBeInTheDocument()
  })

  it('triggers Auto-Crawl and Fawesome Watch buttons and handles 409 conflicts', async () => {
    let autoRunning = false
    let watchCalls = 0

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/auto-crawl/status') {
        return { status: 200, body: { ...sampleAutoCrawlStatus, is_running: autoRunning } }
      }
      if (url.pathname === '/api/admin/auto-crawl/run' && init.method === 'POST') {
        autoRunning = true
        return { status: 202, body: { status: 'started', message: 'Auto-crawl started.' } }
      }
      if (url.pathname === '/api/admin/fawesome/watch' && init.method === 'POST') {
        watchCalls++
        if (watchCalls === 1) return { status: 202, body: { status: 'started', message: 'Fawesome watch started.' } }
        return { status: 409, body: { detail: 'A Fawesome watch run is already in progress.' } }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    const flixkissBtn = await screen.findByRole('button', { name: 'Check FlixKiss now' })
    await userEvent.click(flixkissBtn)
    expect(await screen.findByText('Auto-crawl started.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check FlixKiss now' })).toBeDisabled())

    const fawesomeBtn = screen.getByRole('button', { name: 'Check Fawesome now' })
    await userEvent.click(fawesomeBtn)
    expect(await screen.findByText('Fawesome watch started.')).toBeInTheDocument()
    await userEvent.click(fawesomeBtn)
    expect(await screen.findByText('A Fawesome watch run is already in progress.')).toBeInTheDocument()
  })

  it('gracefully handles missing /api/admin/crawls endpoint (404)', async () => {
    mockFetch((url) => defaultScraperResponse(url))

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    expect(await screen.findByText('FlixKiss Crawler')).toBeInTheDocument()
    expect(screen.getAllByText('Awaiting endpoint')).toHaveLength(2)
    expect(screen.queryByText('Could not load crawler progress')).not.toBeInTheDocument()
  })

  it('renders crawler cards directly when /api/scrape/status embeds crawls', async () => {
    const fetchMock = mockFetch((url) => {
      if (url.pathname === '/api/scrape/status') {
        return {
          status: 200,
          body: {
            ...idleScraper,
            crawls: {
              flixkiss: { processed: 12, total: 24, saved: 10, no_stream: 1, failed: 1, rate: '6/min', updated: '2026-12-03T10:15:00Z' },
              fawesome: null,
            },
          },
        }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    expect(await screen.findByText('12 / 24 processed')).toBeInTheDocument()
    expect(screen.getByText('No CLI crawl state recorded yet.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/admin/crawls'))).toBe(false)
  })

  it('triggers stream sweep and polls every 4s while running', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let running = false
    let statusCalls = 0

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/streams/status') {
        statusCalls++
        return { status: 200, body: { ...sampleStreamStatus, is_running: running } }
      }
      if (url.pathname === '/api/admin/streams/sweep' && init.method === 'POST') {
        running = true
        return { status: 202, body: { status: 'started', message: 'Stream sweep started.' } }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    await screen.findByText('Auto every 15m')
    const btn = screen.getByRole('button', { name: 'Run stream sweep' })
    await userEvent.click(btn)

    expect(await screen.findByText('Stream sweep started.')).toBeInTheDocument()
    const sweeperSection = screen.getByText('Stream Health / Sweeper').closest('section')!
    expect(await within(sweeperSection).findByText('Running')).toBeInTheDocument()

    const callsBefore = statusCalls
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4100)
    })
    expect(statusCalls).toBeGreaterThan(callsBefore)
  })

  it('shows toast on 409 conflict when stream sweep is already running', async () => {
    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/streams/sweep' && init.method === 'POST') {
        return { status: 409, body: { detail: 'Sweep already running.' } }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')
    const btn = await screen.findByRole('button', { name: 'Run stream sweep' })
    await userEvent.click(btn)

    expect(await screen.findByText('Sweep already running.')).toBeInTheDocument()
  })

  it('shows Preparing catalog queue loading state and sends async_mode=true for single FlixKiss movie', async () => {
    let resolveCatalog!: (v: Response) => void
    let resolveMovie!: (v: Response) => void
    const requestedUrls: string[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
        const url = new URL(String(input), 'http://localhost')
        requestedUrls.push(`${init.method ?? 'GET'} ${url.pathname}${url.search}`)
        const def = defaultScraperResponse(url)
        if (def) return Promise.resolve(new Response(JSON.stringify(def.body), { status: def.status }))
        if (url.pathname === '/api/scrape/catalog' && init.method === 'POST') {
          return new Promise<Response>((r) => {
            resolveCatalog = r
          })
        }
        if (url.pathname === '/api/scrape/movie/1423191' && init.method === 'POST') {
          return new Promise<Response>((r) => {
            resolveMovie = r
          })
        }
        throw new Error(`Unexpected fetch ${init.method ?? 'GET'} ${url.pathname}`)
      }),
    )

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    const startCatalog = await screen.findByRole('button', { name: 'Start catalog scrape' })
    await userEvent.click(startCatalog)
    expect(await screen.findByRole('button', { name: 'Preparing catalog queue...' })).toBeDisabled()

    await act(async () => {
      resolveCatalog(
        new Response(JSON.stringify({ status: 'started', queued_movies: 20, category: 'popular', message: 'Queued 20.' }), {
          status: 200,
        }),
      )
    })
    expect(await screen.findByText('Queued 20.')).toBeInTheDocument()

    const idInput = screen.getByLabelText('TMDB movie ID')
    await userEvent.type(idInput, '1423191')
    const scrapeButtons = screen.getAllByRole('button', { name: 'Scrape' })
    await userEvent.click(scrapeButtons[0])

    expect(await screen.findByText(/Scraping in browser\.\.\./)).toBeInTheDocument()
    expect(requestedUrls).toContain('POST /api/scrape/movie/1423191?async_mode=true')

    await act(async () => {
      resolveMovie(
        new Response(JSON.stringify({ status: 'queued', message: 'Queued FlixKiss scrape for 1423191.' }), { status: 200 }),
      )
    })
    expect(await screen.findByText('Queued FlixKiss scrape for 1423191.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'open movie record' })).toHaveAttribute('href', '/admin/movies/1423191')
  })

  it('starts Fawesome catalog scrape and keeps DB stats visible if site count fails', async () => {
    mockFetch((url, init) => {
      if (url.pathname === '/api/scrape/count') return { status: 500, body: {} }
      if (url.pathname === '/api/scrape/fawesome/catalog' && init.method === 'POST') {
        return {
          status: 200,
          body: {
            status: 'started',
            source: 'fawesome',
            movies_on_site: 58000,
            queued_movies: 50,
            candidates_to_scan: 1200,
            only_with_stream: true,
            message: 'Check /api/scrape/status for real-time progress.',
          },
        }
      }
      return defaultScraperResponse(url)
    })

    renderRoutes([{ path: '/admin/scraper', element: <ScraperPage /> }], '/admin/scraper')

    expect(await screen.findByText('1,240')).toBeInTheDocument()
    expect(screen.getByText(/Site counts unavailable right now/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Start Fawesome scrape' }))
    expect(await screen.findByText(/1,200 candidates \(58,000 on Fawesome\)/)).toBeInTheDocument()
  })
})

describe('MovieEditPage Refresh stream and stream_ok states', () => {
  it('updates cached movie on 200 and surfaces toast errors on 502 and 422', async () => {
    const movieBrokenStream = makeAdminMovie({ tmdb_id: '42', title: 'Test Movie', m3u8_url: 'https://stale.example/x.m3u8', stream_ok: false })
    const movieWithStream = makeAdminMovie({ tmdb_id: '42', title: 'Test Movie', m3u8_url: 'https://cdn.example/fresh.m3u8', stream_ok: true })
    let mode: '502' | '422' | '200' = '502'

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/movies/42') return { status: 200, body: movieBrokenStream }
      if (url.pathname === '/api/admin/categories') return { status: 200, body: { items: [] } }
      if (url.pathname === '/api/movies/facets') return { status: 200, body: { total: 1, sources: [], categories: [], genres: [] } }
      if (url.pathname === '/api/admin/movies/42/refresh-stream' && init.method === 'POST') {
        if (mode === '502') return { status: 502, body: { detail: 'Upstream stream source failed.' } }
        if (mode === '422') return { status: 422, body: { detail: 'Movie is DRM protected.' } }
        return { status: 200, body: movieWithStream }
      }
    })

    const { client } = renderRoutes(
      [{ path: '/admin/movies/:id', element: <MovieEditPage /> }],
      '/admin/movies/42',
    )

    const refreshBtn = await screen.findByRole('button', { name: 'Refresh stream' })
    expect(screen.getByText('Broken')).toBeInTheDocument()

    await userEvent.click(refreshBtn)
    expect(await screen.findByText('Upstream stream source failed.')).toBeInTheDocument()

    mode = '422'
    await userEvent.click(refreshBtn)
    expect(await screen.findByText('Movie is DRM protected.')).toBeInTheDocument()

    mode = '200'
    await userEvent.click(refreshBtn)
    expect(await screen.findByText('Stream refreshed.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Working')).toBeInTheDocument())
    expect(client.getQueryData(['admin', 'movie', '42'])).toMatchObject({ m3u8_url: 'https://cdn.example/fresh.m3u8', stream_ok: true })
  })

  it('shows Not available to stream on public MoviePage when stream_ok is false', async () => {
    const movieBroken = makeMovie({ tmdb_id: '42', title: 'Dead Stream Movie', m3u8_url: 'https://stale.example/x.m3u8', stream_ok: false })
    mockFetch((url) => {
      if (url.pathname === '/api/movies/42') return { status: 200, body: movieBroken }
      if (url.pathname === '/api/movies/42/related') return { status: 200, body: [] }
    })

    renderRoutes([{ path: '/movie/:id', element: <MoviePage /> }], '/movie/42')
    expect(await screen.findByText('Not available to stream')).toBeInTheDocument()
  })
})
