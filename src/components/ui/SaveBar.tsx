import type { ReactNode } from 'react'
import { Save } from 'lucide-react'
import { cn } from '@/lib/format'
import { Button } from './Button'

interface SaveBarProps {
  dirty: boolean
  saving?: boolean
  onDiscard: () => void
  /** Leave out to make the Save button submit the surrounding form. */
  onSave?: () => void
  /** Form id to submit when the bar sits outside the form. */
  form?: string
  message?: ReactNode
  className?: string
}

/** Sticky "Unsaved changes" bar with Save and Discard. Hidden while there is nothing to save. */
export function SaveBar({ dirty, saving, onDiscard, onSave, form, message, className }: SaveBarProps) {
  if (!dirty && !saving) return null
  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className={cn(
        'sticky bottom-0 z-20 -mx-4 flex items-center justify-end gap-3 border-t border-amber-500/30 bg-ink-900/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur sm:mx-0 sm:rounded-card sm:border',
        className,
      )}
    >
      <span className="mr-auto flex items-center gap-2 text-sm text-amber-200">
        <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
        {message ?? 'Unsaved changes'}
      </span>
      <Button variant="ghost" onClick={onDiscard} disabled={saving}>
        Discard
      </Button>
      <Button type={onSave ? 'button' : 'submit'} form={form} onClick={onSave} loading={saving} icon={<Save className="h-4 w-4" />}>
        Save changes
      </Button>
    </div>
  )
}
