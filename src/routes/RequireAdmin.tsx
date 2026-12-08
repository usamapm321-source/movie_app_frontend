import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { ApiError, onUnauthorized } from '@/api/client'
import { useSession } from '@/hooks/useSession'
import { queryKeys } from '@/hooks/queries'
import { AdminLayout } from '@/layouts/AdminLayout'
import { PageSpinner } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { SESSION_ENDED_MESSAGE } from '@/lib/redirect'


/**
 * Gate for /admin/*. This only decides what to render: the backend authorises every admin API call on its
 * own, so bypassing this component exposes nothing.
 */
export function RequireAdmin() {
  const { admin, isLoading, error, refetch, isRefetching } = useSession()
  const location = useLocation()
  const qc = useQueryClient()
  const toast = useToast()

  // Any admin API call answering 401 (expired / revoked session) drops the cached identity -> redirect below
  useEffect(
    () =>
      onUnauthorized(() => {
        if (qc.getQueryData(queryKeys.session)) {
          qc.setQueryData(queryKeys.session, null)
          qc.removeQueries({ queryKey: ['admin'] })
          qc.removeQueries({ queryKey: queryKeys.sessions })
          toast.error(SESSION_ENDED_MESSAGE)
        }
      }),
    [qc, toast],
  )

  if (isLoading) return <PageSpinner label="Checking your session" />
  if (error && !admin) {
    const offline = error instanceof ApiError && (error.status === 0 || error.status === 408)
    return (
      <div className="mx-auto max-w-lg px-4 py-24">
        {offline ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-card border border-ink-700 bg-ink-900 px-6 py-14 text-center">
            <WifiOff className="h-8 w-8 text-fg-subtle" aria-hidden="true" />
            <p className="font-medium text-fg">Can’t reach the server</p>
            <p className="max-w-sm text-sm text-fg-muted">Check your connection. You are still signed in if your session was valid.</p>
            <Button variant="secondary" size="sm" loading={isRefetching} onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <ErrorState title="Could not verify your session" error={error} onRetry={() => refetch()} />
        )}
      </div>
    )
  }
  if (!admin) {
    const next = location.pathname + location.search
    return <Navigate to={`/admin/login?next=${encodeURIComponent(next)}`} replace />
  }
  return <AdminLayout admin={admin} />
}

/** Superuser-only pages: a friendly message for other admins (the backend answers 403 anyway). */
export function RequireSuperuser({ children }: { children?: ReactNode }) {
  const { admin } = useSession()
  if (admin && !admin.is_superuser) {
    return <EmptyState title="Superusers only" description="Only a superuser can manage administrator accounts. Ask one if you need a change." />
  }
  return <>{children ?? <Outlet />}</>
}
