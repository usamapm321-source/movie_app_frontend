type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'danger' | 'info'

/** Badge colour for an audit action, by group. */
export function actionTone(action: string): Tone {
  if (action === 'auth.login_failed') return 'danger'
  if (action.startsWith('auth.')) return 'info'
  if (action.startsWith('movie.')) return 'brand'
  if (action.startsWith('category.')) return 'ok'
  if (action.startsWith('admin.')) return 'warn'
  return 'neutral' // stream.*, crawl.*
}

const GROUP_LABELS: Record<string, string> = {
  'auth.': 'Sign-in & account',
  'movie.': 'Movies',
  'category.': 'Categories',
  'admin.': 'Administrators',
  'stream.': 'Streams',
  'crawl.': 'Crawlers',
}

/** Filter options: one "group" entry per prefix present, then the exact actions. */
export function actionOptions(actions: string[]): Array<{ value: string; label: string; group: boolean }> {
  const prefixes = [...new Set(actions.map((a) => (a.includes('.') ? a.slice(0, a.indexOf('.') + 1) : a)))].sort()
  return [
    ...prefixes.map((p) => ({ value: p, label: `${GROUP_LABELS[p] ?? p} (all)`, group: true })),
    ...[...actions].sort().map((a) => ({ value: a, label: a, group: false })),
  ]
}

/** movie:<id> -> editor, category:<id> -> category page; anything else has no link. */
export function targetHref(target: string | null): string | null {
  if (!target) return null
  const i = target.indexOf(':')
  if (i < 0) return null
  const kind = target.slice(0, i)
  const id = target.slice(i + 1)
  if (!id) return null
  if (kind === 'movie') return `/admin/movies/${encodeURIComponent(id)}`
  if (kind === 'category' && /^\d+$/.test(id)) return `/admin/categories/${id}`
  return null
}
