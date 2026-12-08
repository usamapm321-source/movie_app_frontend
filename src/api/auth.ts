import { request } from './client'
import type { AdminSessionInfo, AdminUser, SessionResponse } from '@/types/admin'

export const authApi = {
  login: (email: string, password: string) =>
    request<SessionResponse>('/api/auth/login', { method: 'POST', body: { email, password }, authenticated: false }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST', authenticated: false }),
  me: (signal?: AbortSignal) => request<AdminUser>('/api/auth/me', { signal, authenticated: false }),
  /** This browser stays signed in (new cookie); every other session ends. 403 = wrong current password. */
  changePassword: (current_password: string, new_password: string) =>
    request<SessionResponse>('/api/auth/change-password', { method: 'POST', body: { current_password, new_password }, authenticated: true }),
  sessions: (signal?: AbortSignal) => request<AdminSessionInfo[]>('/api/auth/sessions', { signal, authenticated: true }),
  revokeSession: (id: number) => request<void>(`/api/auth/sessions/${id}`, { method: 'DELETE', authenticated: true }),
  revokeOtherSessions: () =>
    request<{ revoked: number }>('/api/auth/sessions/revoke-others', { method: 'POST', authenticated: true }),
}
