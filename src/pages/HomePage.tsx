import { useHome } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { HeroBanner, HeroFallback, HeroSkeleton } from '@/components/movies/HeroBanner'
import { MovieRowSkeleton, StaticMovieRow } from '@/components/movies/MovieRow'
import { EmptyState, ErrorState } from '@/components/ui/Feedback'

const SKELETON_ROWS = ['Trending Now', 'New Releases', 'Best of All Time']

/**
 * Banner and rows come ready-made from GET /api/movies/home: ranked automatically (trending / all-time scores)
 * and filled top to bottom, so every movie appears once on the page.
 */
export function HomePage() {
  useDocumentTitle('Home')
  const home = useHome()
  const data = home.data
  // Featured movies without a backdrop are shown too: the banner falls back to their poster
  const heroMovies = data?.featured ?? []

  if (home.isError) {
    return (
      <div className="px-4 pt-28 sm:px-8 lg:px-12">
        <ErrorState title="The catalog is unavailable" error={home.error} onRetry={() => home.refetch()} />
      </div>
    )
  }

  if (data && data.featured.length === 0 && data.rows.length === 0) {
    return (
      <div className="px-4 pt-28 sm:px-8 lg:px-12">
        <EmptyState title="No movies yet" description="The catalog is empty. Movies appear here once they have been scraped from a source." />
      </div>
    )
  }

  return (
    <>
      {home.isPending ? <HeroSkeleton /> : heroMovies.length ? <HeroBanner movies={heroMovies} /> : <HeroFallback />}
      <div className="relative z-10 -mt-10 space-y-10 sm:-mt-14 sm:space-y-12">
        {data
          ? data.rows.map((r) => (
              <StaticMovieRow key={r.key} title={r.title} movies={r.movies} seeAllHref={r.href} category={r.type === 'category' ? r.category : null} />
            ))
          : SKELETON_ROWS.map((t) => <MovieRowSkeleton key={t} title={t} />)}
      </div>
    </>
  )
}
