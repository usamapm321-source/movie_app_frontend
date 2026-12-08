import { useEffect, useRef, useState, type ComponentType } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bot, Captions, ExternalLink, Film, History, LayoutDashboard, LayoutTemplate, LogOut, Menu, Shapes, UserCog, Users, X,
} from 'lucide-react'
import { Brand } from '@/components/Brand'
import { useLogout } from '@/hooks/useSession'
import { useToast } from '@/components/ui/Toast'
import { Badge } from '@/components/ui/Feedback'
import { cn } from '@/lib/format'
import type { AdminUser } from '@/types/admin'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
  superuserOnly?: boolean
}

interface NavSection {
  title?: string
  items: NavItem[]
}

const ADMIN_NAV: NavSection[] = [
  { items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    title: 'Content',
    items: [
      { to: '/admin/movies', label: 'Movies', icon: Film },
      { to: '/admin/categories', label: 'Categories', icon: Shapes },
      { to: '/admin/home-preview', label: 'Home preview', icon: LayoutTemplate },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/admin/scraper', label: 'Crawlers & streams', icon: Bot },
      { to: '/admin/subtitles', label: 'Subtitles', icon: Captions },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/admin/admins', label: 'Administrators', icon: Users, superuserOnly: true },
      { to: '/admin/audit', label: 'Audit log', icon: History },
      { to: '/admin/account', label: 'My account', icon: UserCog },
    ],
  },
]

function Sidebar({ admin, onNavigate }: { admin: AdminUser; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const logout = useLogout()
  const toast = useToast()
  const name = admin.display_name || admin.email

  const signOut = () =>
    logout.mutate(undefined, {
      onSettled: () => {
        toast.success('Signed out.')
        navigate('/admin/login', { replace: true })
      },
    })

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Brand to="/admin" suffix="Admin" />
      </div>
      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Admin">
        {ADMIN_NAV.map((section, i) => {
          const items = section.items.filter((n) => !n.superuserOnly || admin.is_superuser)
          if (!items.length) return null
          return (
            <div key={section.title ?? i}>
              {section.title ? (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">{section.title}</p>
              ) : null}
              <ul className="space-y-0.5">
                {items.map(({ to, label, icon: Icon, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-white/8 text-white before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brand-500'
                            : 'text-fg-muted hover:bg-white/5 hover:text-white',
                        )
                      }
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>
      <div className="shrink-0 space-y-1 border-t border-ink-700 p-3">
        <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-fg-muted hover:bg-white/5 hover:text-white">
          <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open site
        </a>
        <div className="flex items-center gap-3 rounded-lg px-3 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600/20 text-sm font-semibold uppercase text-brand-400" aria-hidden="true">
            {name[0]}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg" title={admin.email}>
              {name}
            </p>
            <Badge tone={admin.is_superuser ? 'brand' : 'neutral'} className="mt-0.5 px-1.5 py-0 text-[10px]">
              {admin.is_superuser ? 'Superuser' : 'Admin'}
            </Badge>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          disabled={logout.isPending}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-fg-muted hover:bg-white/5 hover:text-white disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
        </button>
      </div>
    </div>
  )
}

/** Small screens: the sidebar in a modal <dialog> (focus trap, Esc and the inert page come from the browser). */
function Drawer({ open, onClose, admin }: { open: boolean; onClose: () => void; admin: AdminUser }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal?.()
    if (!open && el.open) el.close?.()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label="Navigation"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose() // the scrim
      }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-ink-700 bg-ink-900 p-0 text-fg backdrop:bg-black/70 lg:hidden"
    >
      {open ? (
        <div className="relative h-full">
          <button type="button" onClick={onClose} className="absolute right-3 top-4 z-10 rounded-md p-1.5 text-fg-muted hover:text-white" aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
          <Sidebar admin={admin} onNavigate={onClose} />
        </div>
      ) : null}
    </dialog>
  )
}

export function AdminLayout({ admin }: { admin: AdminUser }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const menuButton = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(false), [location.pathname])

  const close = () => {
    setOpen(false)
    menuButton.current?.focus()
  }

  return (
    <div className="min-h-dvh bg-ink-950 lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-ink-700 bg-ink-900 lg:block">
        <Sidebar admin={admin} />
      </aside>

      <Drawer open={open} onClose={close} admin={admin} />

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-ink-700 bg-ink-950/95 px-4 backdrop-blur lg:hidden">
        <button ref={menuButton} type="button" onClick={() => setOpen(true)} className="rounded-md p-2 text-fg hover:bg-white/10" aria-label="Open navigation" aria-expanded={open}>
          <Menu className="h-5 w-5" />
        </button>
        <Brand to="/admin" suffix="Admin" />
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </main>
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
        {description ? <div className="mt-1 text-sm text-fg-muted">{description}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function Panel({ title, actions, children, className, id }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-24 rounded-card border border-ink-700 bg-ink-900', className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-fg">{title}</h2>
          {actions}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  )
}
