import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, RefreshCw, Search, X } from 'lucide-react'
import { auditApi } from '@/api/admin'
import { queryKeys } from '@/hooks/queries'
import { intParam, useQueryState } from '@/hooks/useQueryState'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader } from '@/layouts/AdminLayout'
import { actionOptions, actionTone, targetHref } from '@/components/admin/misc/audit'
import { Badge, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { Spinner } from '@/components/ui/Spinner'
import { cn, formatDate, formatNumber, formatRelative } from '@/lib/format'
import type { AuditQuery } from '@/types/admin'

const LIMIT = 50

export function AuditPage() {
  useDocumentTitle('Audit log')
  const [q, setQ, resetQ] = useQueryState({ page: '1', action: '', target: '', admin: '' })
  const page = Math.max(1, intParam(q.page) ?? 1)

  const [targetInput, setTargetInput] = useState(q.target)
  const target = useDebouncedValue(targetInput.trim(), 300)
  useEffect(() => {
    if (target !== q.target) setQ({ target })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  // Keep the box in step with back/forward navigation
  useEffect(() => setTargetInput((v) => (v.trim() === q.target ? v : q.target)), [q.target])

  const query: AuditQuery = {
    page,
    limit: LIMIT,
    action: q.action || undefined,
    target: q.target || undefined,
    admin_id: intParam(q.admin),
  }
  const audit = useQuery({
    queryKey: queryKeys.audit(query),
    queryFn: ({ signal }) => auditApi.list(query, signal),
    placeholderData: keepPreviousData,
  })
  const data = audit.data

  // Admins seen so far (the API has no list for non-superusers): id -> email, for the admin filter
  const seenAdmins = useRef(new Map<number, string>())
  for (const e of data?.items ?? []) if (e.admin_id != null) seenAdmins.current.set(e.admin_id, e.admin_email ?? `#${e.admin_id}`)
  const adminOptions = [...seenAdmins.current.entries()].sort((a, b) => a[1].localeCompare(b[1]))

  const options = useMemo(() => actionOptions(data?.actions ?? (q.action ? [q.action] : [])), [data?.actions, q.action])
  const [open, setOpen] = useState<Set<number>>(new Set())
  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const filtered = Boolean(q.action || q.target || q.admin)

  return (
    <>
      <PageHeader
        title="Audit log"
        description={data ? `${formatNumber(data.total)} recorded changes, newest first.` : 'Every change made in the admin panel, newest first.'}
        actions={
          <Button variant="outline" size="sm" onClick={() => audit.refetch()} loading={audit.isFetching && !audit.isPending} icon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Select aria-label="Filter by action" value={q.action} onChange={(e) => setQ({ action: e.target.value })} className="lg:w-64">
          <option value="">All actions</option>
          <optgroup label="Groups">
            {options.filter((o) => o.group).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Actions">
            {options.filter((o) => !o.group).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        </Select>
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
          <Input type="search" value={targetInput} onChange={(e) => setTargetInput(e.target.value)} placeholder="Target, e.g. movie:969681" aria-label="Filter by target" className="pl-9" />
        </div>
        <Select aria-label="Filter by admin" value={q.admin} onChange={(e) => setQ({ admin: e.target.value })} className="lg:w-60">
          <option value="">All admins</option>
          {adminOptions.map(([id, email]) => (
            <option key={id} value={String(id)}>
              {email}
            </option>
          ))}
          {q.admin && !seenAdmins.current.has(Number(q.admin)) ? <option value={q.admin}>Admin #{q.admin}</option> : null}
        </Select>
        {filtered ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTargetInput('')
              resetQ()
            }}
            icon={<X className="h-4 w-4" />}
          >
            Clear filters
          </Button>
        ) : null}
        {audit.isFetching && !audit.isPending ? <Spinner className="h-4 w-4 text-fg-muted" label="Updating" /> : null}
      </div>

      {audit.isError ? (
        <ErrorState title="Could not load the audit log" error={audit.error} onRetry={() => audit.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-card border border-ink-700 bg-ink-900">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-ink-700 bg-ink-850 text-xs uppercase tracking-wider text-fg-subtle">
                <tr>
                  <th scope="col" className="w-10 py-3 pl-4">
                    <span className="sr-only">Details</span>
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">Time</th>
                  <th scope="col" className="px-3 py-3 font-medium">Admin</th>
                  <th scope="col" className="px-3 py-3 font-medium">Action</th>
                  <th scope="col" className="px-3 py-3 font-medium">Target</th>
                  <th scope="col" className="px-3 py-3 pr-4 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className={cn('divide-y divide-ink-700', audit.isPlaceholderData && 'opacity-60')}>
                {!data
                  ? Array.from({ length: 8 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={6} className="px-4 py-3">
                          <Skeleton className="h-6 w-full" />
                        </td>
                      </tr>
                    ))
                  : data.items.map((e) => {
                      const expanded = open.has(e.id)
                      const href = targetHref(e.target)
                      const hasDetails = e.details && Object.keys(e.details).length > 0
                      return (
                        <Fragment key={e.id}>
                          <tr className="hover:bg-white/[0.02]">
                            <td className="py-2.5 pl-4">
                              {hasDetails ? (
                                <button
                                  type="button"
                                  onClick={() => toggle(e.id)}
                                  aria-expanded={expanded}
                                  aria-controls={`audit-${e.id}`}
                                  aria-label={`${expanded ? 'Hide' : 'Show'} details of ${e.action}`}
                                  className="rounded p-1 text-fg-muted hover:bg-white/5 hover:text-fg"
                                >
                                  {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </button>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-fg-muted">
                              <time dateTime={e.at ?? undefined} title={formatDate(e.at, true)}>
                                {formatRelative(e.at)}
                              </time>
                            </td>
                            <td className="max-w-[14rem] truncate px-3 py-2.5 text-fg" title={e.admin_email ?? undefined}>
                              {e.admin_email ?? '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge tone={actionTone(e.action)} className="font-mono">
                                {e.action}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs">
                              {href ? (
                                <Link to={href} className="text-fg hover:text-white hover:underline">
                                  {e.target}
                                </Link>
                              ) : (
                                <span className="text-fg-muted">{e.target ?? '—'}</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 pr-4 font-mono text-xs text-fg-muted">{e.ip_address ?? '—'}</td>
                          </tr>
                          {expanded ? (
                            <tr id={`audit-${e.id}`} className="bg-ink-850">
                              <td />
                              <td colSpan={5} className="px-3 py-3 pr-4">
                                <pre className="scrollbar-thin max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-950 p-3 font-mono text-xs leading-relaxed text-fg-muted">
                                  {JSON.stringify(e.details, null, 2)}
                                </pre>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
              </tbody>
            </table>
          </div>
          {data && data.items.length === 0 ? (
            <div className="p-6">
              <EmptyState compact title={filtered ? 'No entries match these filters' : 'No changes recorded yet'} />
            </div>
          ) : null}
          {data && data.total_pages > 1 ? (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-ink-700 px-4 py-3 sm:flex-row">
              <span className="text-sm text-fg-muted">
                {formatNumber((data.page - 1) * data.limit + 1)}–{formatNumber(Math.min(data.page * data.limit, data.total))} of {formatNumber(data.total)}
              </span>
              <Pagination page={data.page} totalPages={data.total_pages} onChange={(p) => setQ({ page: String(p) }, { keepPage: true })} />
            </div>
          ) : null}
        </div>
      )}
    </>
  )
}
