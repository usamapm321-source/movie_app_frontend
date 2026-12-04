import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { BrowsePage } from './BrowsePage'
import { HomePage } from './HomePage'
import { makeMovie, mockFetch, renderWithRouter } from '@/test/utils'

const facets = { total: 2, sources: [{ name: 'fawesome', count: 2 }], categories: [], genres: [{ name: 'Drama', count: 5 }] }
const list = { page: 1, limit: 30, total: 1, total_pages: 1, movies: [makeMovie({ backdrop_url: 'https://img/b.jpg' })] }

function catalog() {
  return mockFetch((url) => {
    if (url.pathname === '/api/movies/facets') return { status: 200, body: facets }
    if (url.pathname === '/api/movies') return { status: 200, body: list }
    return undefined
  })
}

function listQueries(fetch: ReturnType<typeof catalog>) {
  return fetch.mock.calls
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((u) => u.pathname === '/api/movies')
    .map((u) => Object.fromEntries(u.searchParams))
}

afterEach(() => vi.unstubAllGlobals())

describe('automatic ranking', () => {
  it('browse lists trending movies first by default', async () => {
    const fetch = catalog()
    renderWithRouter(<BrowsePage />, '/browse')
    await screen.findByRole('heading', { name: 'All movies' })
    expect(listQueries(fetch)[0]).toMatchObject({ sort: 'trending', order: 'desc' })
    expect(screen.getByRole('combobox', { name: 'Sort by' })).toHaveValue('trending')
  })

  it('browse keeps the new-releases filter from the home page link', async () => {
    const fetch = catalog()
    renderWithRouter(<BrowsePage />, '/browse?sort=trending&min_year=2025')
    await screen.findByRole('heading', { name: 'New releases' })
    expect(listQueries(fetch)[0]).toMatchObject({ sort: 'trending', min_year: '2025' })
    expect(screen.getByRole('button', { name: 'Remove filter Released 2025 or later' })).toBeInTheDocument()
  })

  it('home shows the rows the backend built, each movie once', async () => {
    const row = (key: string, title: string, ids: string[]) => ({
      key,
      title,
      href: `/browse?sort=${key}`,
      movies: ids.map((id) => makeMovie({ tmdb_id: id, title: `Movie ${id}` })),
    })
    const fetch = mockFetch((url) =>
      url.pathname === '/api/movies/home'
        ? {
            status: 200,
            body: {
              featured: [makeMovie({ tmdb_id: 'f1', title: 'Featured One', backdrop_url: 'https://img/b.jpg' })],
              rows: [row('trending', 'Trending Now', ['1', '2']), row('popular', 'Best of All Time', ['3'])],
            },
          }
        : undefined,
    )
    renderWithRouter(<HomePage />, '/')
    expect(await screen.findByText('Movie 3')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Best of All Time' })).getByText('Movie 3')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Trending Now' })).getByText('Movie 1')).toBeInTheDocument()
    expect(fetch.mock.calls.map(([u]) => new URL(String(u), 'http://localhost').pathname)).toEqual(['/api/movies/home'])
  })
})
