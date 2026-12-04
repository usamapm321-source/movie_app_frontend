import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { BrowsePage } from './BrowsePage'
import { makeMovie, mockFetch, renderWithRouter } from '@/test/utils'

const facets = { total: 2, sources: [], categories: [], genres: [] }
const empty = { page: 1, limit: 30, total: 0, total_pages: 0, movies: [] }
const trending = { page: 1, limit: 30, total: 1, total_pages: 1, movies: [makeMovie({ tmdb_id: 't1', title: 'Trending Pick' })] }

afterEach(() => vi.unstubAllGlobals())

describe('search', () => {
  it('shows trending movies when nothing matches', async () => {
    mockFetch((url) => {
      if (url.pathname === '/api/movies/facets') return { status: 200, body: facets }
      if (url.pathname === '/api/movies') return { status: 200, body: url.searchParams.get('search') ? empty : trending }
      return undefined
    })
    renderWithRouter(<BrowsePage />, '/browse?q=zzqxw')
    expect(await screen.findByText('No movies match your search')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Trending movies you might like' })).toBeInTheDocument()
    expect(await screen.findByText('Trending Pick')).toBeInTheDocument()
  })

  it('does not show the fallback when the search has results', async () => {
    const fetch = mockFetch((url) => {
      if (url.pathname === '/api/movies/facets') return { status: 200, body: facets }
      if (url.pathname === '/api/movies') return { status: 200, body: trending }
      return undefined
    })
    renderWithRouter(<BrowsePage />, '/browse?q=dragon')
    expect(await screen.findByText('Trending Pick')).toBeInTheDocument()
    expect(screen.queryByText('Trending movies you might like')).not.toBeInTheDocument()
    const lists = fetch.mock.calls.map(([i]) => new URL(String(i), 'http://localhost')).filter((u) => u.pathname === '/api/movies')
    expect(lists).toHaveLength(1)
    expect(Object.fromEntries(lists[0].searchParams)).toMatchObject({ search: 'dragon', sort: 'trending' })
  })
})
