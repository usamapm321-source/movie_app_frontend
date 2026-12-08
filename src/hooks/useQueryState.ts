import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

type Values<T extends Record<string, string>> = { [K in keyof T]: string }

/**
 * Filters kept in the URL query string, so a filtered view can be shared and survives reloads.
 * Values equal to their default (or empty) are left out of the URL. Changing any key other than `page` resets
 * `page` unless `keepPage` is set.
 *
 *   const [q, setQ] = useQueryState({ search: '', status: 'all', page: '1' })
 *   setQ({ status: 'inactive' })
 */
export function useQueryState<T extends Record<string, string>>(defaults: T) {
  const [params, setParams] = useSearchParams()

  const values = useMemo(() => {
    const out = {} as Values<T>
    for (const key of Object.keys(defaults) as Array<keyof T>) out[key] = params.get(key as string) ?? defaults[key]
    return out
    // defaults is usually an inline literal: compare by content
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, JSON.stringify(defaults)])

  const update = useCallback(
    (patch: Partial<Values<T>>, opts: { keepPage?: boolean; replace?: boolean } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === '' || v === defaults[k]) next.delete(k)
            else next.set(k, String(v))
          }
          if (!opts.keepPage && !('page' in patch)) next.delete('page')
          return next
        },
        { replace: opts.replace ?? true },
      )
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setParams, JSON.stringify(defaults)],
  )

  const reset = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [setParams])

  return [values, update, reset] as const
}

/** "true" / "false" query values -> boolean | undefined (anything else). */
export function boolParam(v: string): boolean | undefined {
  return v === 'true' ? true : v === 'false' ? false : undefined
}

export function intParam(v: string): number | undefined {
  const n = Number.parseInt(v, 10)
  return Number.isFinite(n) ? n : undefined
}
