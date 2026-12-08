import type { CategoryRules } from '@/types/admin'

/** Same shape the API makes from a name: a-z, 0-9 and single hyphens ("Action & Adventure" -> "action-and-adventure"). */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function emptyRules(): CategoryRules {
  return { genres: [], tags: [], title_keywords: [], keywords: [], min_year: null, max_year: null }
}

/** No rules at all = a hand-picked category (nothing is added automatically). */
export function hasRules(r: CategoryRules): boolean {
  return Boolean(r.genres.length || r.tags.length || r.title_keywords.length || r.keywords.length || r.min_year !== null || r.max_year !== null)
}

export function rulesEqual(a: CategoryRules, b: CategoryRules): boolean {
  const norm = (r: CategoryRules) =>
    JSON.stringify([r.genres, r.tags, r.title_keywords, r.keywords, r.min_year ?? null, r.max_year ?? null])
  return norm(a) === norm(b)
}

/** One line describing what a category's rules match, for lists. */
export function describeRules(r: CategoryRules): string {
  const parts: string[] = []
  if (r.genres.length) parts.push(`genres: ${r.genres.join(', ')}`)
  if (r.tags.length) parts.push(`tags: ${r.tags.join(', ')}`)
  if (r.title_keywords.length) parts.push(`title: ${r.title_keywords.join(', ')}`)
  if (r.keywords.length) parts.push(`keywords: ${r.keywords.join(', ')}`)
  if (r.min_year !== null || r.max_year !== null) parts.push(`years ${r.min_year ?? '…'}–${r.max_year ?? '…'}`)
  return parts.length ? parts.join(' · ') : 'Hand-picked (no rules)'
}
