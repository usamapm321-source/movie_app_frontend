import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ImageOff, RotateCcw, Trash2, Upload } from 'lucide-react'
import { cn } from '@/lib/format'
import { errorMessage } from '@/lib/errors'
import { IMAGE_ACCEPT, validateImageFile } from '@/lib/upload'
import { Button } from './Button'

type Aspect = 'poster' | 'backdrop' | 'logo' | 'banner'

const ASPECTS: Record<Aspect, string> = {
  poster: 'aspect-[2/3] w-40',
  backdrop: 'aspect-video w-full max-w-sm',
  logo: 'aspect-[3/1] w-full max-w-sm',
  banner: 'aspect-[3/1] w-full max-w-md',
}

interface ImageUploadProps {
  label: string
  src: string
  aspect?: Aspect
  /** Uploads the file; call onProgress with 0..1. Throw (e.g. an ApiError) to show an error. */
  onUpload: (file: File, onProgress: (fraction: number) => void) => Promise<unknown>
  onRemove?: () => Promise<unknown>
  onReset?: () => Promise<unknown>
  /** Show "Reset to source" (e.g. only when the field was edited). */
  canReset?: boolean
  disabled?: boolean
  /** Rendered under the buttons: a URL field, an "Edited" hint, ... */
  children?: ReactNode
  hint?: ReactNode
}

/**
 * Preview + Upload/Replace, Remove and Reset to source. Files are checked in the browser first (type, 10 MB);
 * the upload shows its progress. Images can also be dropped onto the preview.
 */
export function ImageUpload({ label, src, aspect = 'poster', onUpload, onRemove, onReset, canReset, disabled, children, hint }: ImageUploadProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [pending, setPending] = useState<'remove' | 'reset' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [broken, setBroken] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const busy = disabled || progress !== null || pending !== null

  const send = async (file: File | undefined) => {
    if (!file) return
    const problem = validateImageFile(file)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setProgress(0)
    try {
      await onUpload(file, setProgress)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }

  const run = async (kind: 'remove' | 'reset', fn?: () => Promise<unknown>) => {
    if (!fn) return
    setError(null)
    setPending(kind)
    try {
      await fn()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(null)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!busy) void send(e.dataTransfer.files?.[0])
  }

  const showImage = src && broken !== src
  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="text-sm font-medium text-fg">
        {label}
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'relative overflow-hidden rounded-lg border border-ink-600',
          aspect === 'logo' ? 'bg-[repeating-conic-gradient(#1c1c22_0%_25%,#141419_0%_50%)] bg-[length:16px_16px]' : 'bg-ink-850',
          dragging && 'border-brand-400 ring-2 ring-brand-500/40',
          ASPECTS[aspect],
        )}
      >
        {showImage ? (
          <img src={src} alt={`${label} preview`} onError={() => setBroken(src)} className={cn('h-full w-full', aspect === 'logo' ? 'object-contain p-2' : 'object-cover')} />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-fg-subtle">
            <ImageOff className="h-6 w-6" aria-hidden="true" />
            {src ? 'Image could not be loaded' : 'No image'}
          </div>
        )}
        {progress !== null ? (
          <div className="absolute inset-x-0 bottom-0 bg-black/70 px-2 py-1.5">
            <div
              className="h-1.5 overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-label={`Uploading ${label}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div className="h-full bg-brand-500 transition-[width]" style={{ width: `${Math.max(4, progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-center text-[11px] text-white">{progress >= 1 ? 'Processing…' : `Uploading ${Math.round(progress * 100)}%`}</p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          accept={IMAGE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={`${src ? 'Replace' : 'Upload'} ${label}`}
          onChange={(e) => void send(e.target.files?.[0])}
          disabled={busy}
        />
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()} icon={<Upload className="h-4 w-4" />}>
          {src ? 'Replace' : 'Upload'}
        </Button>
        {onRemove && src ? (
          <Button size="sm" variant="ghost" disabled={busy} loading={pending === 'remove'} onClick={() => void run('remove', onRemove)} icon={<Trash2 className="h-4 w-4" />}>
            Remove
          </Button>
        ) : null}
        {onReset && canReset ? (
          <Button size="sm" variant="ghost" disabled={busy} loading={pending === 'reset'} onClick={() => void run('reset', onReset)} icon={<RotateCcw className="h-4 w-4" />}>
            Reset to source
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-fg-subtle">{hint}</p>
      ) : null}
      {children}
    </div>
  )
}
