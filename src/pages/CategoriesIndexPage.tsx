import { Link } from 'react-router-dom'
import { usePublicCategories } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { categoryHref, tint } from '@/components/movies/categoryStyle'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { formatNumber } from '@/lib/format'
import type { PublicCategory } from '@/types/movie'

const gridClasses = 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'

function CategoryCard({ category }: { category: PublicCategory }) {
  return (
    <Link
      to={categoryHref(category.slug)}
      className="group relative isolate flex aspect-[16/10] flex-col justify-end overflow-hidden rounded-card p-4 ring-1 ring-white/10 transition hover:ring-white/30 focus-visible:outline-offset-4"
      style={category.image_url ? undefined : { background: `linear-gradient(140deg, ${tint(category.color, 0.55, 'rgba(255,255,255,0.12)')}, ${tint(category.color, 0.12, 'rgba(255,255,255,0.03)')})` }}
    >
      {category.image_url ? (
        <>
          <img src={category.image_url} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
        </>
      ) : category.icon ? (
        <span className="absolute right-3 top-2 text-5xl opacity-90 transition duration-300 group-hover:scale-110 sm:text-6xl" aria-hidden="true">
          {category.icon}
        </span>
      ) : null}
      <h2 className="text-base font-semibold leading-tight text-white drop-shadow sm:text-lg">
        {category.image_url && category.icon ? (
          <span className="mr-1.5" aria-hidden="true">
            {category.icon}
          </span>
        ) : null}
        {category.name}
      </h2>
      <p className="text-xs text-white/75">
        {formatNumber(category.movie_count)} {category.movie_count === 1 ? 'movie' : 'movies'}
      </p>
    </Link>
  )
}

export function CategoriesIndexPage() {
  useDocumentTitle('Categories')
  const categories = usePublicCategories()

  return (
    <div className="px-4 pb-8 pt-24 sm:px-8 lg:px-12">
      <h1 className="mb-8 text-2xl font-semibold tracking-tight sm:text-3xl">Categories</h1>
      {categories.isError ? (
        <ErrorState title="Could not load categories" error={categories.error} onRetry={() => categories.refetch()} />
      ) : categories.isPending ? (
        <div className={gridClasses} aria-busy="true" aria-label="Loading categories">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="aspect-[16/10] rounded-card" />
          ))}
        </div>
      ) : categories.data.length === 0 ? (
        <EmptyState title="No categories yet" description="Categories appear here once they have playable movies." />
      ) : (
        <ul className={gridClasses}>
          {categories.data.map((c) => (
            <li key={c.id}>
              <CategoryCard category={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
