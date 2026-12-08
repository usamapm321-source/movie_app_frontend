import { request } from './client'
import type { CategoryMoviesPage, CategorySortField, PublicCategory, SortOrder } from '@/types/movie'

/** Public browse categories (docs/API.md §3.16, §3.17). */
export const categoriesApi = {
  list: (signal?: AbortSignal) => request<{ items: PublicCategory[] }>('/api/categories', { signal }),
  /** 404 for an unknown or deactivated category. */
  get: (
    slug: string,
    query: { page?: number; limit?: number; sort?: CategorySortField; order?: SortOrder },
    signal?: AbortSignal,
  ) => request<CategoryMoviesPage>(`/api/categories/${encodeURIComponent(slug)}`, { query: { ...query }, signal }),
}
