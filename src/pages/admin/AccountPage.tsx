import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { KeyRound, LogOut, Monitor } from 'lucide-react'
import { ApiError } from '@/api/client'
import { authApi } from '@/api/auth'
import { queryKeys } from '@/hooks/queries'
import { useSession } from '@/hooks/useSession'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader, Panel } from '@/layouts/AdminLayout'
import { parseUserAgent } from '@/components/admin/misc/userAgent'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Badge, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { errorMessage, fieldErrors } from '@/lib/errors'
import { formatDate, formatRelative } from '@/lib/format'
import type { AdminSessionInfo } from '@/types/admin'

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    new_password: z.string().min(10, 'At least 10 characters.').max(256, 'At most 256 characters.'),
    confirm: z.string().min(1, 'Repeat the new password.'),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Passwords do not match.' })
  .refine((v) => !v.current_password || v.new_password !== v.current_password, {
    path: ['new_password'],
    message: 'Choose a password different from the current one.',
  })
type PasswordValues = z.infer<typeof passwordSchema>

function ProfilePanel() {
  const { admin } = useSession()
  if (!admin) return null
  const rows: Array<[string, React.ReactNode]> = [
    ['Email', admin.email],
    ['Display name', admin.display_name || <span className="text-fg-subtle">Not set</span>],
    ['Role', <Badge key="role" tone={admin.is_superuser ? 'brand' : 'neutral'}>{admin.is_superuser ? 'Superuser' : 'Admin'}</Badge>],
    ['Last sign-in', admin.last_login_at ? <span title={formatDate(admin.last_login_at, true)}>{formatRelative(admin.last_login_at)}</span> : 'Never'],
    ['Account created', formatDate(admin.created_at)],
  ]
  return (
    <Panel title="Profile">
      <dl className="space-y-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="text-fg-subtle">{k}</dt>
            <dd className="text-fg sm:text-right">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-fg-subtle">A superuser can change your email, name or role on the Administrators page.</p>
    </Panel>
  )
}

function ChangePasswordPanel() {
  const toast = useToast()
  const qc = useQueryClient()
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '', confirm: '' },
  })
  const [formError, setFormError] = useState<string | null>(null)

  const change = useMutation({
    mutationFn: (v: PasswordValues) => authApi.changePassword(v.current_password, v.new_password),
    onMutate: () => setFormError(null),
    onSuccess: (res) => {
      reset()
      // The response carries the refreshed identity; this browser keeps its (new) session
      if (res?.admin) qc.setQueryData(queryKeys.session, res.admin)
      qc.invalidateQueries({ queryKey: queryKeys.sessions })
      toast.success('Password changed', { details: 'Other browsers were signed out; this one stays signed in.' })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 403) {
        setError('current_password', { message: 'The current password is not correct.' })
        return
      }
      if (err instanceof ApiError && err.status === 429) {
        setFormError('Too many attempts. Wait a few minutes and try again.')
        return
      }
      const { fields, other } = fieldErrors(err, ['current_password', 'new_password'])
      for (const [f, msg] of Object.entries(fields)) setError(f as keyof PasswordValues, { message: msg })
      if (other.length || !Object.keys(fields).length) setFormError(other.join(' ') || errorMessage(err))
    },
  })

  return (
    <Panel title="Change password">
      <form noValidate onSubmit={handleSubmit((v) => change.mutate(v))} className="space-y-4">
        {/* Helps password managers pair the new password with this account */}
        <input type="text" name="username" autoComplete="username" value="" readOnly hidden />
        <Field label="Current password" error={errors.current_password?.message}>
          {(p) => <Input {...p} {...register('current_password')} type="password" autoComplete="current-password" />}
        </Field>
        <Field label="New password" error={errors.new_password?.message} hint="At least 10 characters.">
          {(p) => <Input {...p} {...register('new_password')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Confirm new password" error={errors.confirm?.message}>
          {(p) => <Input {...p} {...register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        {formError ? (
          <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {formError}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-fg-subtle">Every other browser is signed out; this one stays signed in.</p>
          <Button type="submit" loading={change.isPending} icon={<KeyRound className="h-4 w-4" />}>
            Change password
          </Button>
        </div>
      </form>
    </Panel>
  )
}

function SessionsPanel() {
  const toast = useToast()
  const qc = useQueryClient()
  const sessions = useQuery({ queryKey: queryKeys.sessions, queryFn: ({ signal }) => authApi.sessions(signal) })
  const [confirmAll, setConfirmAll] = useState(false)

  const revoke = useMutation({
    mutationFn: (s: AdminSessionInfo) => authApi.revokeSession(s.id),
    onSuccess: (_r, s) => {
      toast.success(`Signed out ${parseUserAgent(s.user_agent)}.`)
      qc.invalidateQueries({ queryKey: queryKeys.sessions })
    },
    onError: (err) => {
      toast.error(errorMessage(err))
      qc.invalidateQueries({ queryKey: queryKeys.sessions })
    },
  })
  const revokeOthers = useMutation({
    mutationFn: () => authApi.revokeOtherSessions(),
    onSuccess: (res) => {
      setConfirmAll(false)
      const n = res?.revoked ?? 0
      toast.success(n ? `Signed out ${n} other browser${n === 1 ? '' : 's'}.` : 'No other browsers were signed in.')
      qc.invalidateQueries({ queryKey: queryKeys.sessions })
    },
  })

  const list = sessions.data ? [...sessions.data].sort((a, b) => Number(b.current) - Number(a.current)) : null
  const others = list?.filter((s) => !s.current).length ?? 0

  return (
    <Panel
      title="Active sessions"
      actions={
        others > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              revokeOthers.reset()
              setConfirmAll(true)
            }}
            icon={<LogOut className="h-3.5 w-3.5" />}
          >
            Sign out all other browsers
          </Button>
        ) : null
      }
    >
      {sessions.isError ? (
        <ErrorState compact title="Could not load your sessions" error={sessions.error} onRetry={() => sessions.refetch()} />
      ) : !list ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="scrollbar-thin -mx-5 -my-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-fg-subtle">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Browser</th>
                <th scope="col" className="px-3 py-3 font-medium">IP address</th>
                <th scope="col" className="px-3 py-3 font-medium">Signed in</th>
                <th scope="col" className="px-3 py-3 font-medium">Expires</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {list.map((s) => {
                const label = parseUserAgent(s.user_agent)
                return (
                  <tr key={s.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Monitor className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                        <span className="text-fg" title={s.user_agent ?? undefined}>
                          {label}
                        </span>
                        {s.current ? <Badge tone="ok">This browser</Badge> : null}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-fg-muted">{s.ip_address ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-fg-muted" title={formatDate(s.created_at, true)}>
                      {formatRelative(s.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-fg-muted">{formatDate(s.expires_at, true)}</td>
                    <td className="px-5 py-3 text-right">
                      {!s.current ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={revoke.isPending && revoke.variables?.id === s.id}
                          onClick={() => revoke.mutate(s)}
                          aria-label={`Sign out ${label}${s.ip_address ? ` (${s.ip_address})` : ''}`}
                        >
                          Sign out
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={confirmAll}
        title="Sign out all other browsers?"
        description={`${others} other browser${others === 1 ? '' : 's'} will be signed out. This browser stays signed in.`}
        confirmLabel="Sign out others"
        loading={revokeOthers.isPending}
        error={revokeOthers.isError ? errorMessage(revokeOthers.error) : null}
        onCancel={() => setConfirmAll(false)}
        onConfirm={() => revokeOthers.mutate()}
      />
    </Panel>
  )
}

export function AccountPage() {
  useDocumentTitle('My account')
  return (
    <>
      <PageHeader title="My account" description="Your profile, password and signed-in browsers." />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfilePanel />
        <ChangePasswordPanel />
        <div className="lg:col-span-2">
          <SessionsPanel />
        </div>
      </div>
    </>
  )
}
