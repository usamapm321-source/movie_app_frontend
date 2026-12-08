import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CategoriesIndexPage } from './CategoriesIndexPage'
import { CategoryPage } from './CategoryPage'
import { HomePage } from './HomePage'
import { MoviePage } from './MoviePage'
import { makeMovie, mockFetch, renderRoutes } from '@/test/utils'

const sampleCategory = {
  id: 3,
  slug: 'midnight-thrillers',
  name: 'Midnight Thrillers',
  description: 'Dark suspense movies for late night.',
  icon: '🌙',
  color: '#7c3aed',
  image_url: '',
  movie_count: 26,
}

describe('Public categories and category integration', () => {
  it('renders /categories index grid with movie counts and links to /category/:slug', async () => {
    mockFetch((url) => (url.pathname === '/api/categories' ? { status: 200, body: { items: [sampleCategory] } } : undefined))

    renderRoutes([{ path: '/categories', element: <CategoriesIndexPage /> }], '/categories')

    expect(await screen.findByText('Midnight Thrillers')).toBeInTheDocument()
    expect(screen.getByText('26 movies')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Midnight Thrillers/i })).toHaveAttribute('href', '/category/midnight-thrillers')
  })

  it('renders /category/:slug, changes sort, paginates, and shows 404 for unknown slug', async () => {
    const requests: string[] = []
    mockFetch((url) => {
      if (url.pathname === '/api/categories/midnight-thrillers') {
        requests.push(url.search)
        const page = Number(url.searchParams.get('page') ?? '1')
        return {
          status: 200,
          body: {
            category: sampleCategory,
            page,
            limit: 24,
            total: 26,
            total_pages: 2,
            movies: [makeMovie({ tmdb_id: String(page * 10), title: `Thriller #${page}` })],
          },
        }
      }
      if (url.pathname === '/api/categories/unknown') {
        return { status: 404, body: { detail: 'Category not found' } }
      }
      return undefined
    })

    const { router } = renderRoutes([{ path: '/category/:slug', element: <CategoryPage /> }], '/category/midnight-thrillers')

    expect(await screen.findByRole('heading', { name: 'Midnight Thrillers' })).toBeInTheDocument()
    expect(screen.getByText('Thriller #1')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'rating')
    await waitFor(() => expect(router.state.location.search).toContain('sort=rating'))

    await userEvent.click(screen.getByRole('button', { name: '2' }))
    expect(await screen.findByText('Thriller #2')).toBeInTheDocument()
    await waitFor(() => expect(requests.some((s) => s.includes('page=2'))).toBe(true))

    // 404 state
    renderRoutes([{ path: '/category/:slug', element: <CategoryPage /> }], '/category/unknown')
    expect(await screen.findByText('Category not found')).toBeInTheDocument()
  })

  it('renders category rows on HomePage with category accent and See all link', async () => {
    mockFetch((url) => {
      if (url.pathname === '/api/movies/home') {
        return {
          status: 200,
          body: {
            featured: [],
            rows: [
              {
                key: 'cat-midnight-thrillers',
                title: 'Midnight Thrillers',
                href: '/category/midnight-thrillers',
                type: 'category',
                category: { id: 3, slug: 'midnight-thrillers', name: 'Midnight Thrillers', icon: '🌙', color: '#7c3aed' },
                movies: [makeMovie({ tmdb_id: '7', title: 'Night Call' })],
              },
            ],
          },
        }
      }
      return undefined
    })

    renderRoutes([{ path: '/', element: <HomePage /> }], '/')

    expect(await screen.findByRole('heading', { name: 'Midnight Thrillers' })).toBeInTheDocument()
    expect(screen.getByTestId('row-accent')).toHaveStyle({ backgroundColor: '#7c3aed' })
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/category/midnight-thrillers')
  })

  it('shows age_rating badge and clickable category_labels chips on MoviePage', async () => {
    mockFetch((url) => {
      if (url.pathname === '/api/movies/42') {
        return {
          status: 200,
          body: makeMovie({
            tmdb_id: '42',
            title: 'Classified Film',
            age_rating: 'PG-13',
            category_labels: [{ id: 3, slug: 'midnight-thrillers', name: 'Midnight Thrillers', icon: '🌙', color: '#7c3aed' }],
          }),
        }
      }
      if (url.pathname === '/api/movies/42/related') return { status: 200, body: [] }
      return undefined
    })

    renderRoutes([{ path: '/movie/:id', element: <MoviePage /> }], '/movie/42')

    expect(await screen.findByRole('heading', { name: 'Classified Film' })).toBeInTheDocument()
    expect(screen.getByText('PG-13')).toBeInTheDocument()
    const chip = screen.getByRole('link', { name: /Midnight Thrillers/i })
    expect(chip).toHaveAttribute('href', '/category/midnight-thrillers')
  })
})
