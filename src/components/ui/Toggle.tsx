import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/format'
import { Spinner } from './Spinner'

interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Visible label. Use `aria-label` instead for a bare switch (e.g. in a table cell). */
  label?: ReactNode
  description?: ReactNode
  disabled?: boolean
  loading?: boolean
  className?: string
  'aria-label'?: string
  size?: 'sm' | 'md'
}

/** An on/off switch (role="switch"). Space and Enter toggle it like a button. */
export function Toggle({ checked, onChange, label, description, disabled, loading, className, size = 'md', ...aria }: ToggleProps) {
  const id = useId()
  const track = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'
  const knob = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'
  const shift = size === 'sm' ? 'translate-x-4' : 'translate-x-5'
  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ? undefined : aria['aria-label']}
      aria-describedby={description ? `${id}-desc` : undefined}
      disabled={disabled || loading}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 disabled:cursor-not-allowed disabled:opacity-50',
        track,
        checked ? 'bg-brand-600' : 'bg-ink-600',
      )}
    >
      <span className={cn('flex items-center justify-center rounded-full bg-white shadow transition-transform', knob, checked ? shift : 'translate-x-0')}>
        {loading ? <Spinner className="h-3 w-3 text-ink-700" /> : null}
      </span>
    </button>
  )
  if (!label) return <span className={className}>{button}</span>
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium text-fg">
          {label}
        </label>
        {description ? (
          <p id={`${id}-desc`} className="text-xs text-fg-subtle">
            {description}
          </p>
        ) : null}
      </div>
      {button}
    </div>
  )
}
