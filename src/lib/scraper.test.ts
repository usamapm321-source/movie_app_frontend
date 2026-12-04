import { describe, expect, it } from 'vitest'
import { applyRefreshStreamResponse, normalizeCrawls, normalizeScrapeCount } from './scraper'
import { makeMovie } from '@/test/utils'
import type { AdminStats } from '@/types/admin'

const sampleStats: AdminStats = {
  total_movies: 31759,
  with_stream: 31744,
  without_stream: 15,
  by_source: [
    { key: 'fawesome', count: 31176 },
    { key: 'flixkiss', count: 583 },
  ],
  by_category: [
    { key: 'popular', count: 320 },
    { key: 'anime', count: 95 },
  ],
  top_genres: [],
  recent_movies: [],
  subtitle_jobs: {},
  generated_subtitles: 0,
  scraper: { is_running: false, current_task: 'Idle', scraped_count: 0, total_queued: 0, errors: [] },
  admins: 1,
}

describe('normalizeScrapeCount', () => {
  it('normalizes backend MovieCountResponse paired with AdminStats', () => {
    const res = normalizeScrapeCount(
      {
        status: 'success',
        site_name: 'FlixKiss',
        total_movies_on_site: 100000,
        total_catalog_pages: 500,
        categories: {
          popular: { category: 'popular', total_movies: 10000, total_pages: 500 },
          anime_movies: { category: 'anime_movies', total_movies: 2500, total_pages: 125 },
        },
        database: {
          total_scraped: 31759,
          with_stream_ready: 31744,
          pending_streams: 15,
        },
      },
      sampleStats,
    )

    expect(res.totalInDb).toBe(31759)
    expect(res.siteTotal).toBe(100000)
    expect(res.siteName).toBe('FlixKiss')
    expect(res.withStream).toBe(31744)
    expect(res.withoutStream).toBe(15)
    expect(res.sources).toEqual([
      { key: 'fawesome', db: 31176, site: null, withStream: null, sitePages: null },
      { key: 'flixkiss', db: 583, site: 100000, withStream: null, sitePages: null },
    ])
    expect(res.categories).toEqual([
      { key: 'popular', db: 320, site: 10000, sitePages: 500 },
      { key: 'anime', db: 95, site: 2500, sitePages: 125 },
    ])
  })

  it('falls back to AdminStats when /api/scrape/count has not arrived', () => {
    const res = normalizeScrapeCount(undefined, sampleStats)
    expect(res.totalInDb).toBe(31759)
    expect(res.siteTotal).toBeNull()
    expect(res.sources).toHaveLength(2)
    expect(res.categories).toHaveLength(2)
  })

  it('ignores zero site counts when TMDB site lookup is unconfigured', () => {
    const res = normalizeScrapeCount(
      {
        site_name: 'FlixKiss',
        total_movies_on_site: 0,
        categories: { popular: { category: 'popular', total_movies: 0, total_pages: 0 } },
        database: { total_scraped: 1558, with_stream_ready: 1550, pending_streams: 8 },
      },
      sampleStats,
    )
    expect(res.totalInDb).toBe(1558)
    expect(res.siteTotal).toBeNull()
    expect(res.sources.find((s) => s.key === 'flixkiss')?.site).toBeNull()
    expect(res.categories.find((c) => c.key === 'popular')?.site).toBeNull()
  })

  it('still supports legacy dict and nested db/site count shapes', () => {
    const res = normalizeScrapeCount({
      db: {
        total: 50,
        by_source: [{ key: 'flixkiss', count: 50 }],
        by_category: [{ key: 'anime', count: 25 }],
      },
      site: {
        total: 100,
        by_source: [{ key: 'flixkiss', count: 100 }],
        by_category: [{ key: 'anime', count: 80 }],
      },
    })

    expect(res.totalInDb).toBe(50)
    expect(res.siteTotal).toBe(100)
    expect(res.sources).toEqual([{ key: 'flixkiss', db: 50, site: 100, withStream: null, sitePages: null }])
    expect(res.categories).toEqual([{ key: 'anime', db: 25, site: 80, sitePages: null }])
  })
})

describe('normalizeCrawls', () => {
  it('normalizes exact data/crawl/flixkiss.json and movies.json fields', () => {
    const now = Date.parse('2026-12-03T16:10:00')
    const res = normalizeCrawls(
      {
        flixkiss: {
          processed: 598,
          queued_so_far: 701,
          saved: 583,
          no_stream: 15,
          failed: 0,
          movies_per_sec: 0.67,
          updated: '2026-12-03 16:09:25',
        },
        fawesome: {
          scanned: 53760,
          to_scan: 53760,
          saved: 31176,
          no_stream: 22544,
          no_data: 38,
          failed: 2,
          pages_per_sec: 3.03,
          eta_hours: 0.0,
          updated: '2026-12-03 15:19:26',
        },
      },
      now,
    )

    expect(res).toEqual({
      flixkiss: {
        key: 'flixkiss',
        label: 'FlixKiss Crawler',
        isRunning: true,
        status: null,
        processed: 598,
        total: 701,
        saved: 583,
        noStream: 15,
        failed: 0,
        rate: '0.67/s',
        etaHours: null,
        updated: '2026-12-03 16:09:25',
      },
      fawesome: {
        key: 'fawesome',
        label: 'Fawesome Crawler',
        isRunning: false,
        status: null,
        processed: 53760,
        total: 53760,
        saved: 31176,
        noStream: 22544,
        failed: 2,
        rate: '3.03/s',
        etaHours: 0,
        updated: '2026-12-03 15:19:26',
      },
    })
  })

  it('returns null when crawler container is absent', () => {
    expect(normalizeCrawls(undefined)).toBeNull()
    expect(normalizeCrawls({ is_running: false })).toBeNull()
  })
})

describe('applyRefreshStreamResponse', () => {
  it('merges full Movie, wrapped movie, or m3u8_url patch', () => {
    const base = makeMovie({ tmdb_id: '42', m3u8_url: '' })
    const full = makeMovie({ tmdb_id: '42', m3u8_url: 'https://cdn.example/new.m3u8' })

    expect(applyRefreshStreamResponse(base, full)?.m3u8_url).toBe('https://cdn.example/new.m3u8')
    expect(applyRefreshStreamResponse(base, { movie: full })?.m3u8_url).toBe('https://cdn.example/new.m3u8')
    expect(applyRefreshStreamResponse(base, { m3u8_url: 'https://cdn.example/patch.m3u8' })?.m3u8_url).toBe(
      'https://cdn.example/patch.m3u8',
    )
  })
})
