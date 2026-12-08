import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import type { CastMember } from '@/types/movie'

interface CastEditorProps {
  value: CastMember[]
  onChange: (next: CastMember[]) => void
}

/** Editable list of cast entries (name, role, photo URL). */
export function CastEditor({ value, onChange }: CastEditorProps) {
  const update = (index: number, patch: Partial<CastMember>) => {
    const next = value.map((item, i) => (i === index ? { ...item, ...patch } : item))
    onChange(next)
  }

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index))
  }

  const add = () => {
    onChange([...value, { name: '', role: '', photo: '' }])
  }

  return (
    <div className="space-y-3">
      {value.length === 0 ? (
        <p className="text-xs text-fg-subtle">No cast entries.</p>
      ) : (
        <ul className="space-y-2.5">
          {value.map((member, i) => (
            <li key={i} className="grid gap-2 rounded-lg border border-ink-700 bg-ink-850/60 p-2.5 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center">
              <Input
                value={member.name ?? ''}
                onChange={(e) => update(i, { name: e.target.value })}
                placeholder="Actor name"
                aria-label={`Cast ${i + 1} name`}
              />
              <Input
                value={member.role ?? ''}
                onChange={(e) => update(i, { role: e.target.value })}
                placeholder="Character / role"
                aria-label={`Cast ${i + 1} role`}
              />
              <Input
                value={member.photo ?? ''}
                onChange={(e) => update(i, { photo: e.target.value })}
                type="url"
                placeholder="Photo URL (optional)"
                aria-label={`Cast ${i + 1} photo URL`}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove cast member ${member.name || i + 1}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-fg-muted hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" size="sm" onClick={add} icon={<Plus className="h-4 w-4" />}>
        Add cast member
      </Button>
    </div>
  )
}
