import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import { cn } from '@/lib/format'

type ToastTone = 'success' | 'error'

export interface ToastOptions {
  /** Second line, e.g. result counts or the server's detail. */
  details?: ReactNode
  /** Milliseconds; default about 6 s (errors a little longer). */
  duration?: number
}

interface ToastItem {
  id: number
  tone: ToastTone
  message: string
  details?: ReactNode
}

interface ToastApi {
  success: (message: string, opts?: ToastOptions) => void
  error: (message: string, opts?: ToastOptions) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (tone: ToastTone, message: string, opts: ToastOptions = {}) => {
      const id = nextId.current++
      // The same message twice in a row (e.g. several requests failing with 401) shows once
      setItems((all) => [...all.filter((t) => t.message !== message).slice(-3), { id, tone, message, details: opts.details }])
      window.setTimeout(() => dismiss(id), opts.duration ?? (tone === 'error' ? 8000 : 6000))
    },
    [dismiss],
  )
  const api = useMemo<ToastApi>(
    () => ({ success: (m, o) => push('success', m, o), error: (m, o) => push('error', m, o) }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-ink-850 px-4 py-3 text-sm shadow-card',
              t.tone === 'error' ? 'border-red-500/30' : 'border-emerald-500/30',
            )}
          >
            {t.tone === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-fg">{t.message}</p>
              {t.details ? <div className="mt-0.5 text-xs text-fg-muted">{t.details}</div> : null}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="text-fg-subtle hover:text-fg" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
