import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MovieEditPage } from './MovieEditPage'
import { MoviesPage } from './MoviesPage'
import { makeAdminMovie, mockFetch, renderRoutes } from '@/test/utils'

const sampleCategories = [
  {
    id: 1,
    slug: 'action-hits',
    name: 'Action Hits',
    description: '',
    icon: '💥',
    color: '#e50914',
    sort_order: 0,
    is_active: true,
    show_on_discover: true,
    rules: { genres: ['Action'], tags: [], title_keywords: [], keywords: [], min_year: null, max_year: null },
    auto_count: 10,
    manual_count: 1,
    excluded_count: 0,
    movie_count: 11,
    public_count: 11,
    image_url: '',
    created_at: null,
    updated_at: null,
  },
]

describe('MovieEditPage diff PATCH, reset_fields, and categories', () => {
  it('sends only dirtyFields on PATCH and sends { reset_fields } when resetting an edited field', async () => {
    const patches: Array<Record<string, unknown>> = []
    let currentMovie = makeAdminMovie({
      tmdb_id: '42',
      title: 'Edited Title',
      year: '2024',
      edited_fields: ['title'],
      source_values: { title: 'Original Source Title' },
      category_links: [{ id: 1, slug: 'action-hits', name: 'Action Hits', icon: '💥', color: '#e50914', source: 'auto', is_active: true }],
    })

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/movies/42' && init.method === 'GET') return { status: 200, body: currentMovie }
      if (url.pathname === '/api/admin/categories') return { status: 200, body: { items: sampleCategories } }
      if (url.pathname === '/api/movies/facets') return { status: 200, body: { total: 1, sources: [], categories: [], genres: [] } }
      if (url.pathname === '/api/admin/movies/42' && init.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>
        patches.push(body)
        if (Array.isArray(body.reset_fields) && body.reset_fields.includes('title')) {
          currentMovie = makeAdminMovie({
            ...currentMovie,
            title: 'Original Source Title',
            edited_fields: [],
            source_values: {},
          })
        } else {
          currentMovie = makeAdminMovie({ ...currentMovie, ...body, edited_fields: ['title', 'runtime'] })
        }
        return { status: 200, body: currentMovie }
      }
      if (url.pathname === '/api/admin/movies/42/categories/reset' && init.method === 'POST') {
        return { status: 200, body: currentMovie }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/movies/:id', element: <MovieEditPage /> }], '/admin/movies/42')

    const runtimeInput = await screen.findByLabelText(/Runtime/i)
    await userEvent.clear(runtimeInput)
    await userEvent.type(runtimeInput, '2h 05m')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0]).toEqual({ runtime: '2h 05m' })
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument()

    // Reset the pinned title back to source value
    const resetBtn = screen.getByRole('button', { name: 'Reset title' })
    await userEvent.click(resetBtn)

    await waitFor(() => expect(patches).toHaveLength(2))
    expect(patches[1]).toEqual({ reset_fields: ['title'] })
    await waitFor(() => expect(screen.getByLabelText(/Title/i)).toHaveValue('Original Source Title'))
  })
})

describe('MoviesPage filters and bulk actions', () => {
  it('selects rows and performs bulk action showing returned counts', async () => {
    const movieA = makeAdminMovie({ tmdb_id: '101', title: 'Alpha Movie', is_active: true })
    const movieB = makeAdminMovie({ tmdb_id: '102', title: 'Beta Movie', is_active: true })
    let bulkBody: Record<string, unknown> | null = null

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/movies' && init.method === 'GET') {
        return { status: 200, body: { page: 1, limit: 25, total: 2, total_pages: 1, movies: [movieA, movieB] } }
      }
      if (url.pathname === '/api/admin/categories') return { status: 200, body: { items: sampleCategories } }
      if (url.pathname === '/api/movies/facets') return { status: 200, body: { total: 2, sources: [], categories: [], genres: [] } }
      if (url.pathname === '/api/admin/movies/bulk' && init.method === 'POST') {
        bulkBody = JSON.parse(String(init.body)) as Record<string, unknown>
        return { status: 200, body: { updated: 2, missing: [], added: 0, removed: 0 } }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/movies', element: <MoviesPage /> }], '/admin/movies')

    await screen.findByText('Alpha Movie')
    await userEvent.click(screen.getByLabelText('Select Alpha Movie'))
    await userEvent.click(screen.getByLabelText('Select Beta Movie'))

    expect(screen.getByText('2 selected')).toBeInTheDocument()
    const bulkBar = screen.getByRole('region', { name: 'Bulk actions' })
    await userEvent.click(within(bulkBar).getByRole('button', { name: 'Hide' }))

    await waitFor(() => expect(bulkBody).toEqual({ ids: ['101', '102'], is_active: false }))
    expect(await screen.findByText(/2 updated/)).toBeInTheDocument()
  })
})
