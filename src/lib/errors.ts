import { ApiError } from '@/api/client'

export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/**
 * FastAPI 422 bodies: detail = [{ loc: ["body", "<field>", ...], msg }]. Returns { field: message } for the
 * fields in `known` (the first error per field), so forms can show them inline. Use the leftovers for a banner.
 */
export function fieldErrors(error: unknown, known?: Iterable<string>): { fields: Record<string, string>; other: string[] } {
  const fields: Record<string, string> = {}
  const other: string[] = []
  if (!(error instanceof ApiError) || error.status !== 422 || !Array.isArray(error.detail)) return { fields, other }
  const allowed = known ? new Set(known) : null
  for (const d of error.detail as Array<{ loc?: unknown[]; msg?: string }>) {
    const msg = (d.msg ?? 'Invalid value.').replace(/^Value error, /, '')
    const loc = (d.loc ?? []).filter((p) => p !== 'body')
    const field = typeof loc[0] === 'string' ? loc[0] : null
    if (field && (!allowed || allowed.has(field))) {
      fields[field] ??= msg
    } else {
      other.push(msg)
    }
  }
  return { fields, other }
}
