import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CategoriesPage } from './CategoriesPage'
import { CategoryDetailPage } from './CategoryDetailPage'
import { makeAdminMovie, mockFetch, renderRoutes } from '@/test/utils'

const emptyRules = { genres: [], tags: [], title_keywords: [], keywords: [], min_year: null, max_year: null }

const catA = {
  id: 1,
  slug: 'action',
  name: 'Action',
  description: 'High octane picks',
  icon: '💥',
  color: '#e50914',
  sort_order: 0,
  is_active: true,
  show_on_discover: true,
  rules: { ...emptyRules, genres: ['Action'] },
  auto_count: 5,
  manual_count: 1,
  excluded_count: 1,
  movie_count: 6,
  public_count: 6,
  image_url: '',
  created_at: null,
  updated_at: null,
}

const catB = {
  ...catA,
  id: 2,
  slug: 'sci-fi',
  name: 'Sci-Fi',
  icon: '🚀',
  color: '#3b82f6',
  sort_order: 1,
}

describe('CategoriesPage', () => {
  it('optimistically reorders categories and posts full id list to /reorder', async () => {
    let list = [catA, catB]
    let reorderIds: number[] | null = null

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/categories' && init.method === 'GET') return { status: 200, body: { items: list } }
      if (url.pathname === '/api/admin/categories/reorder' && init.method === 'POST') {
        reorderIds = (JSON.parse(String(init.body)) as { ids: number[] }).ids
        list = [catB, catA]
        return { status: 200, body: { items: list } }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/categories', element: <CategoriesPage /> }], '/admin/categories')

    await screen.findByText('Action')
    await userEvent.click(screen.getByRole('button', { name: 'Move Sci-Fi up' }))

    await waitFor(() => expect(reorderIds).toEqual([2, 1]))
  })

  it('previews rule matches after typing and surfaces 409 slug conflicts', async () => {
    let previewCalls = 0

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/categories' && init.method === 'GET') return { status: 200, body: { items: [catA] } }
      if (url.pathname === '/api/movies/facets') {
        return { status: 200, body: { total: 10, sources: [], categories: [], genres: [{ name: 'Action', count: 5 }] } }
      }
      if (url.pathname === '/api/admin/categories/preview' && init.method === 'POST') {
        previewCalls++
        return { status: 200, body: { matches: 42, sample: [{ tmdb_id: '10', title: 'Mad Max', year: '2015' }] } }
      }
      if (url.pathname === '/api/admin/categories' && init.method === 'POST') {
        return { status: 409, body: { detail: 'A category with slug “action” already exists.' } }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/categories', element: <CategoriesPage /> }], '/admin/categories')

    await userEvent.click(await screen.findByRole('button', { name: 'New category' }))

    await userEvent.type(screen.getByLabelText('Name'), 'Action')
    const minYearInput = screen.getByLabelText('Minimum year')
    await userEvent.type(minYearInput, '2020')

    expect(await screen.findByText('Matches 42 movies', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(previewCalls).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Mad Max')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Create category' }))
    expect(await screen.findByText(/slug “action” already exists/i)).toBeInTheDocument()
  })
})

describe('CategoryDetailPage', () => {
  it('renders members and excluded tabs, removes auto movies, puts them back, and adds movies', async () => {
    const postBodies: Array<Record<string, unknown>> = []
    let memberItems = [
      { tmdb_id: '11', title: 'Auto Hit', year: '2023', poster_url: '', is_active: true, playable: true, source: 'auto' },
    ]
    let excludedItems = [
      { tmdb_id: '12', title: 'Excluded Gem', year: '2021', poster_url: '', is_active: true, playable: true, source: 'excluded' },
    ]

    mockFetch((url, init) => {
      if (url.pathname === '/api/admin/categories/1' && init.method === 'GET') return { status: 200, body: catA }
      if (url.pathname === '/api/admin/categories/1/movies' && init.method === 'GET') {
        const link = url.searchParams.get('link')
        return {
          status: 200,
          body: { page: 1, limit: 25, total: 1, total_pages: 1, items: link === 'excluded' ? excludedItems : memberItems },
        }
      }
      if (url.pathname === '/api/admin/categories/1/movies' && init.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { add?: string[]; remove?: string[] }
        postBodies.push(body)
        if (body.remove?.includes('11')) {
          memberItems = []
          return { status: 200, body: { added: 0, removed: 1 } }
        }
        if (body.add?.includes('12')) {
          excludedItems = []
          return { status: 200, body: { added: 1, removed: 0 } }
        }
        return { status: 200, body: { added: body.add?.length ?? 0, removed: 0 } }
      }
      if (url.pathname === '/api/admin/movies') {
        return { status: 200, body: { page: 1, limit: 10, total: 1, total_pages: 1, movies: [makeAdminMovie({ tmdb_id: '99', title: 'Fresh Pick' })] } }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/categories/:id', element: <CategoryDetailPage /> }], '/admin/categories/1')

    expect(await screen.findByText('Auto Hit')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(postBodies[0]).toEqual({ remove: ['11'] }))

    await userEvent.click(screen.getByRole('tab', { name: /Excluded/i }))
    expect(await screen.findByText('Excluded Gem')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Put back' }))
    await waitFor(() => expect(postBodies[1]).toEqual({ add: ['12'] }))

    // Add movies search
    await userEvent.type(screen.getByLabelText('Search movies to add'), 'Fresh')
    expect(await screen.findByText('Fresh Pick', {}, { timeout: 2000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(postBodies[2]).toEqual({ add: ['99'] }))
  })
})
