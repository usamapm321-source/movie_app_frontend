import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccountPage } from './AccountPage'
import { AuditPage } from './AuditPage'
import { mockFetch, renderRoutes } from '@/test/utils'

const admin = {
  id: 1,
  email: 'ada@example.com',
  display_name: 'Ada',
  is_active: true,
  is_superuser: true,
  created_at: '2026-01-01T00:00:00Z',
  last_login_at: '2026-12-01T10:00:00Z',
}

describe('AccountPage', () => {
  it('changes password and lists sessions with "This browser" and revokes other sessions', async () => {
    let sessions = [
      {
        id: 10,
        created_at: '2026-12-01T08:00:00Z',
        expires_at: '2026-12-08T08:00:00Z',
        ip_address: '127.0.0.1',
        user_agent: 'Mozilla/5.0 Chrome/120.0.0.0',
        current: true,
      },
      {
        id: 11,
        created_at: '2026-11-30T08:00:00Z',
        expires_at: '2026-12-07T08:00:00Z',
        ip_address: '10.0.0.5',
        user_agent: 'Mozilla/5.0 Firefox/122.0',
        current: false,
      },
    ]
    let pwPayload: Record<string, string> | null = null
    let revokedId: number | null = null

    mockFetch((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: admin }
      if (url.pathname === '/api/auth/sessions' && init.method === 'GET') return { status: 200, body: sessions }
      if (url.pathname === '/api/auth/change-password' && init.method === 'POST') {
        pwPayload = JSON.parse(String(init.body)) as Record<string, string>
        return { status: 200, body: { admin, expires_at: null } }
      }
      if (url.pathname === '/api/auth/sessions/11' && init.method === 'DELETE') {
        revokedId = 11
        sessions = sessions.filter((s) => s.id !== 11)
        return { status: 200, body: { ok: true } }
      }
      return undefined
    })

    renderRoutes([{ path: '/admin/account', element: <AccountPage /> }], '/admin/account')

    expect(await screen.findByText('This browser')).toBeInTheDocument()
    expect(screen.getByText('10.0.0.5')).toBeInTheDocument()

    // Change password
    await userEvent.type(screen.getByLabelText('Current password'), 'old-secret-123')
    await userEvent.type(screen.getByLabelText('New password'), 'new-secret-9876')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-secret-9876')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(pwPayload).toEqual({ current_password: 'old-secret-123', new_password: 'new-secret-9876' }))
    expect(await screen.findByText('Password changed')).toBeInTheDocument()

    // Revoke other browser
    await userEvent.click(screen.getByRole('button', { name: /Sign out .*10\.0\.0\.5/i }))
    await waitFor(() => expect(revokedId).toBe(11))
    await waitFor(() => expect(screen.queryByText('10.0.0.5')).not.toBeInTheDocument())
  })
})

describe('AuditPage', () => {
  it('filters entries and expands audit details', async () => {
    const queries: string[] = []
    mockFetch((url) => {
      if (url.pathname === '/api/admin/audit') {
        queries.push(url.search)
        return {
          status: 200,
          body: {
            page: 1,
            limit: 50,
            total: 1,
            total_pages: 1,
            actions: ['movie.update', 'category.create'],
            items: [
              {
                id: 501,
                at: '2026-12-01T12:00:00Z',
                admin_id: 1,
                admin_email: 'ada@example.com',
                action: 'movie.update',
                target: 'movie:42',
                details: { edited_fields: ['title'] },
                ip_address: '127.0.0.1',
              },
            ],
          },
        }
      }
      return undefined
    })

    renderRoutes(
      [
        { path: '/admin/audit', element: <AuditPage /> },
        { path: '/admin/movies/:id', element: <p>Movie Editor</p> },
      ],
      '/admin/audit',
    )

    expect(await screen.findByText('movie:42')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Show details of movie.update/i }))
    expect(screen.getByText(/edited_fields/)).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Filter by action'), 'movie.update')
    await waitFor(() => expect(queries.some((s) => s.includes('action=movie.update'))).toBe(true))
  })
})
