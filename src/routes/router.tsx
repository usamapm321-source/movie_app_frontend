import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { PublicLayout } from '@/layouts/PublicLayout'
import { HomePage } from '@/pages/HomePage'
import { BrowsePage } from '@/pages/BrowsePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PageSpinner } from '@/components/ui/Spinner'
import { RouteError } from './RouteError'
import { Root } from './Root'

// Split heavier / restricted areas out of the public bundle
const MoviePage = lazy(() => import('@/pages/MoviePage').then((m) => ({ default: m.MoviePage })))
const CategoryPage = lazy(() => import('@/pages/CategoryPage').then((m) => ({ default: m.CategoryPage })))
const CategoriesIndexPage = lazy(() => import('@/pages/CategoriesIndexPage').then((m) => ({ default: m.CategoriesIndexPage })))
const LoginPage = lazy(() => import('@/pages/admin/LoginPage').then((m) => ({ default: m.LoginPage })))
const RequireAdmin = lazy(() => import('./RequireAdmin').then((m) => ({ default: m.RequireAdmin })))
const RequireSuperuser = lazy(() => import('./RequireAdmin').then((m) => ({ default: m.RequireSuperuser })))
const DashboardPage = lazy(() => import('@/pages/admin/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const MoviesPage = lazy(() => import('@/pages/admin/MoviesPage').then((m) => ({ default: m.MoviesPage })))
const MovieEditPage = lazy(() => import('@/pages/admin/MovieEditPage').then((m) => ({ default: m.MovieEditPage })))
const CategoriesPage = lazy(() => import('@/pages/admin/CategoriesPage').then((m) => ({ default: m.CategoriesPage })))
const CategoryDetailPage = lazy(() => import('@/pages/admin/CategoryDetailPage').then((m) => ({ default: m.CategoryDetailPage })))
const HomePreviewPage = lazy(() => import('@/pages/admin/HomePreviewPage').then((m) => ({ default: m.HomePreviewPage })))
const ScraperPage = lazy(() => import('@/pages/admin/ScraperPage').then((m) => ({ default: m.ScraperPage })))
const SubtitlesPage = lazy(() => import('@/pages/admin/SubtitlesPage').then((m) => ({ default: m.SubtitlesPage })))
const AdminsPage = lazy(() => import('@/pages/admin/AdminsPage').then((m) => ({ default: m.AdminsPage })))
const AuditPage = lazy(() => import('@/pages/admin/AuditPage').then((m) => ({ default: m.AuditPage })))
const AccountPage = lazy(() => import('@/pages/admin/AccountPage').then((m) => ({ default: m.AccountPage })))

const page = (node: ReactNode) => <Suspense fallback={<PageSpinner />}>{node}</Suspense>

export const routes = [
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'browse', element: <BrowsePage /> },
          { path: 'movie/:id', element: page(<MoviePage />) },
          { path: 'categories', element: page(<CategoriesIndexPage />) },
          { path: 'category/:slug', element: page(<CategoryPage />) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: 'admin/login', element: page(<LoginPage />) },
      {
        path: 'admin',
        element: page(<RequireAdmin />),
        children: [
          { index: true, element: page(<DashboardPage />) },
          { path: 'movies', element: page(<MoviesPage />) },
          { path: 'movies/:id', element: page(<MovieEditPage />) },
          { path: 'categories', element: page(<CategoriesPage />) },
          { path: 'categories/:id', element: page(<CategoryDetailPage />) },
          { path: 'home-preview', element: page(<HomePreviewPage />) },
          { path: 'scraper', element: page(<ScraperPage />) },
          { path: 'subtitles', element: page(<SubtitlesPage />) },
          { path: 'admins', element: page(<RequireSuperuser>{page(<AdminsPage />)}</RequireSuperuser>) },
          { path: 'audit', element: page(<AuditPage />) },
          { path: 'account', element: page(<AccountPage />) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
