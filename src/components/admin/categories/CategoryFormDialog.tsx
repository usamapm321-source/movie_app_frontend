import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { adminCategoriesApi } from '@/api/admin'
import { invalidateCategoryData, queryKeys, useFacets } from '@/hooks/queries'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { ChipInput } from '@/components/ui/TagInput'
import { Toggle } from '@/components/ui/Toggle'
import { ImageUpload } from '@/components/ui/ImageUpload'
import { useToast } from '@/components/ui/Toast'
import { errorMessage, fieldErrors } from '@/lib/errors'
import type { Category, CategoryCreate, CategoryRules } from '@/types/admin'
import { RulesPreview } from './RulesPreview'
import { SLUG_RE, emptyRules, rulesEqual, slugify } from './rules'

const year = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{4}$/.test(v) && Number(v) >= 1880 && Number(v) <= 2100), 'A year from 1880 to 2100.')

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name.').max(120),
    slug: z
      .string()
      .trim()
      .max(80)
      .refine((v) => v === '' || SLUG_RE.test(v), 'Lowercase letters, digits and single hyphens, e.g. action-adventure.'),
    description: z.string().max(2000),
    icon: z.string().trim().max(16, 'At most 16 characters (one emoji).'),
    color: z
      .string()
      .trim()
      .refine((v) => v === '' || /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v), 'A hex colour like #e50914.'),
    is_active: z.boolean(),
    show_on_discover: z.boolean(),
    genres: z.array(z.string()),
    tags: z.array(z.string()),
    title_keywords: z.array(z.string()),
    keywords: z.array(z.string()),
    min_year: year,
    max_year: year,
  })
  .refine((v) => !v.min_year || !v.max_year || Number(v.min_year) <= Number(v.max_year), {
    path: ['max_year'],
    message: 'Must not be before the minimum year.',
  })
type FormValues = z.infer<typeof schema>

function toForm(c?: Category): FormValues {
  const r = c?.rules ?? emptyRules()
  return {
    name: c?.name ?? '',
    slug: c?.slug ?? '',
    description: c?.description ?? '',
    icon: c?.icon ?? '',
    color: c?.color ?? '',
    is_active: c?.is_active ?? true,
    show_on_discover: c?.show_on_discover ?? true,
    genres: r.genres,
    tags: r.tags,
    title_keywords: r.title_keywords,
    keywords: r.keywords,
    min_year: r.min_year === null ? '' : String(r.min_year),
    max_year: r.max_year === null ? '' : String(r.max_year),
  }
}

function rulesOf(v: Pick<FormValues, 'genres' | 'tags' | 'title_keywords' | 'keywords' | 'min_year' | 'max_year'>): CategoryRules {
  const num = (s: string) => (/^\d{4}$/.test(s.trim()) ? Number(s.trim()) : null)
  return {
    genres: v.genres,
    tags: v.tags,
    title_keywords: v.title_keywords,
    keywords: v.keywords,
    min_year: num(v.min_year),
    max_year: num(v.max_year),
  }
}

const TOP_FIELDS = ['name', 'slug', 'description', 'icon', 'color', 'is_active', 'show_on_discover'] as const
const lower = (t: string) => t.trim().toLowerCase()

interface Props {
  open: boolean
  onClose: () => void
  /** Edit this category; leave out to create one. */
  category?: Category
  /** Called after a new category was created. */
  onCreated?: (c: Category) => void
}

/**
 * Create / edit a category: details, image, rules with a live match preview. After creating, the dialog stays
 * open on the new category so an image can be added.
 */
export function CategoryFormDialog({ open, onClose, category, onCreated }: Props) {
  const qc = useQueryClient()
  const toast = useToast()
  const facets = useFacets()
  const [created, setCreated] = useState<Category | null>(null)
  const current = category ?? created ?? undefined
  const editing = Boolean(current)
  const [slugTouched, setSlugTouched] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(current) })
  const { register, handleSubmit, control, reset, setValue, setError, formState } = form
  const { errors, isDirty } = formState

  // Fresh form each time the dialog opens (or switches to the category just created)
  useEffect(() => {
    if (!open) return
    reset(toForm(current))
    setSlugTouched(Boolean(current))
    setBanner(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, current?.id])

  useEffect(() => {
    if (!open) setCreated(null)
  }, [open])

  const watched = useWatch({ control })
  const rulesKey = JSON.stringify([watched.genres, watched.tags, watched.title_keywords, watched.keywords, watched.min_year, watched.max_year])
  // Same object while the rules are unchanged, so typing a name does not restart the preview's debounce
  const rules = useMemo(
    () =>
      rulesOf({
        genres: watched.genres ?? [],
        tags: watched.tags ?? [],
        title_keywords: watched.title_keywords ?? [],
        keywords: watched.keywords ?? [],
        min_year: watched.min_year ?? '',
        max_year: watched.max_year ?? '',
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rulesKey],
  )

  const syncCache = (c: Category) => {
    qc.setQueryData<Category[]>(queryKeys.adminCategories, (prev) =>
      prev ? (prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [...prev, c]) : prev,
    )
    qc.setQueryData(queryKeys.adminCategory(c.id), c)
  }

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      if (!current) {
        const body: CategoryCreate = {
          name: v.name,
          description: v.description,
          icon: v.icon,
          color: v.color,
          is_active: v.is_active,
          show_on_discover: v.show_on_discover,
          rules: rulesOf(v),
        }
        if (v.slug) body.slug = v.slug
        return { kind: 'created' as const, category: await adminCategoriesApi.create(body) }
      }
      // Only what changed
      const initial = toForm(current)
      const body: Partial<CategoryCreate> = {}
      for (const k of TOP_FIELDS) {
        if (v[k] !== initial[k]) (body as Record<string, unknown>)[k] = v[k]
      }
      if (body.slug === '') delete body.slug
      const nextRules = rulesOf(v)
      if (!rulesEqual(nextRules, current.rules)) body.rules = nextRules
      if (!Object.keys(body).length) return { kind: 'unchanged' as const, category: current }
      return { kind: 'updated' as const, category: await adminCategoriesApi.update(current.id, body) }
    },
    onSuccess: ({ kind, category: c }) => {
      setBanner(null)
      syncCache(c)
      invalidateCategoryData(qc)
      if (kind === 'created') {
        toast.success(`“${c.name}” created.`, { details: `${c.movie_count} movies matched its rules. You can add an image now.` })
        setCreated(c)
        onCreated?.(c)
        reset(toForm(c))
        return
      }
      if (kind === 'updated') toast.success(`“${c.name}” saved.`, { details: `${c.movie_count} movies in it.` })
      reset(toForm(c))
      onClose()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        setError('slug', { message: err.message || 'This slug is already taken.' })
        return
      }
      const { fields, other } = fieldErrors(err, [...TOP_FIELDS, 'rules'])
      for (const [k, msg] of Object.entries(fields)) {
        if (k === 'rules') other.push(`Rules: ${msg}`)
        else setError(k as keyof FormValues, { message: msg })
      }
      setBanner(other.length ? other.join(' ') : Object.keys(fields).length ? null : errorMessage(err))
    },
  })

  const nameField = register('name')
  const slugField = register('slug')
  const color = watched.color ?? ''

  return (
    <Dialog
      open={open}
      onClose={() => !save.isPending && onClose()}
      size="xl"
      title={editing ? `Edit “${current?.name}”` : 'New category'}
      description={editing ? <span className="font-mono text-xs">/category/{current?.slug}</span> : 'Movies are added by its rules, or by hand from the category page.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            {created ? 'Done' : 'Cancel'}
          </Button>
          <Button type="submit" form="category-form" loading={save.isPending} disabled={editing && !isDirty}>
            {editing ? 'Save changes' : 'Create category'}
          </Button>
        </>
      }
    >
      <form id="category-form" noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-6">
          <Field label="Name" error={errors.name?.message} className="sm:col-span-3">
            {(p) => (
              <Input
                {...p}
                {...nameField}
                onChange={(e) => {
                  void nameField.onChange(e)
                  if (!slugTouched) setValue('slug', slugify(e.target.value), { shouldDirty: true })
                }}
                placeholder="Action & Adventure"
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            label="Slug"
            error={errors.slug?.message}
            hint={editing ? 'Changing it changes the public URL.' : 'Filled from the name; edit it if you like.'}
            className="sm:col-span-3"
          >
            {(p) => (
              <Input
                {...p}
                {...slugField}
                onChange={(e) => {
                  setSlugTouched(true)
                  void slugField.onChange(e)
                }}
                placeholder="action-and-adventure"
                className="font-mono"
                autoComplete="off"
              />
            )}
          </Field>
          <Field label="Description" error={errors.description?.message} className="sm:col-span-6">
            {(p) => <Textarea {...p} {...register('description')} rows={2} className="min-h-16" />}
          </Field>
          <Field label="Icon" error={errors.icon?.message} hint="An emoji, e.g. 💥" className="sm:col-span-2">
            {(p) => <Input {...p} {...register('icon')} placeholder="💥" autoComplete="off" />}
          </Field>
          <Field label="Colour" error={errors.color?.message} hint="Hex, e.g. #e50914" className="sm:col-span-2">
            {(p) => (
              <div className="flex gap-2">
                <Input {...p} {...register('color')} placeholder="#e50914" className="flex-1 font-mono" autoComplete="off" />
                <input
                  type="color"
                  aria-label="Pick a colour"
                  value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : /^#[0-9a-fA-F]{3}$/.test(color) ? `#${color.slice(1).replace(/./g, '$&$&')}` : '#e50914'}
                  onChange={(e) => setValue('color', e.target.value, { shouldDirty: true, shouldValidate: true })}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-ink-600 bg-ink-900 p-1"
                />
              </div>
            )}
          </Field>
          <div className="flex flex-col justify-end gap-3 sm:col-span-2">
            <Controller
              control={control}
              name="is_active"
              render={({ field }) => <Toggle label="Active" description="Shown on the site" checked={field.value} onChange={field.onChange} size="sm" />}
            />
            <Controller
              control={control}
              name="show_on_discover"
              render={({ field }) => <Toggle label="Show on home" description="A row on the home page" checked={field.value} onChange={field.onChange} size="sm" />}
            />
          </div>
        </div>

        <section aria-labelledby="category-image-heading" className="space-y-2">
          <h3 id="category-image-heading" className="text-sm font-semibold text-fg">
            Image
          </h3>
          {current ? (
            <ImageUpload
              label="Cover image"
              aspect="banner"
              src={current.image_url}
              hint="JPEG, PNG, WebP or GIF up to 10 MB. Shown on the categories page."
              onUpload={async (file, onProgress) => {
                const c = await adminCategoriesApi.uploadImage(current.id, file, { onProgress })
                syncCache(c)
                if (created) setCreated(c)
                invalidateCategoryData(qc)
                toast.success('Image uploaded.')
              }}
              onRemove={async () => {
                const c = await adminCategoriesApi.removeImage(current.id)
                syncCache(c)
                if (created) setCreated(c)
                invalidateCategoryData(qc)
                toast.success('Image removed.')
              }}
            />
          ) : (
            <p className="rounded-lg border border-dashed border-ink-600 px-4 py-3 text-sm text-fg-subtle">Save first to add an image.</p>
          )}
        </section>

        <section aria-labelledby="category-rules-heading" className="space-y-4">
          <div>
            <h3 id="category-rules-heading" className="text-sm font-semibold text-fg">
              Rules
            </h3>
            <p className="text-xs text-fg-subtle">Movies matching these are added automatically, now and whenever a movie is scraped or edited.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Genres" hint="Exact genre names, any case.">
              {(p) => (
                <Controller
                  control={control}
                  name="genres"
                  render={({ field }) => (
                    <ChipInput {...p} value={field.value} onChange={field.onChange} placeholder="Action, Sci-Fi…" suggestions={facets.data?.genres.map((g) => g.name)} />
                  )}
                />
              )}
            </Field>
            <Field label="Source tags" hint="popular, trending, anime, …">
              {(p) => (
                <Controller
                  control={control}
                  name="tags"
                  render={({ field }) => (
                    <ChipInput
                      {...p}
                      value={field.value}
                      onChange={field.onChange}
                      normalize={(t) => lower(t).replace(/\s+/g, '_')}
                      placeholder="popular"
                      suggestions={facets.data?.categories.map((c) => c.name)}
                    />
                  )}
                />
              )}
            </Field>
            <Field label="Title keywords" hint="Whole words in the title.">
              {(p) => (
                <Controller
                  control={control}
                  name="title_keywords"
                  render={({ field }) => <ChipInput {...p} value={field.value} onChange={field.onChange} normalize={lower} placeholder="avengers" />}
                />
              )}
            </Field>
            <Field label="Keywords" hint="Whole words in the title or description.">
              {(p) => (
                <Controller
                  control={control}
                  name="keywords"
                  render={({ field }) => <ChipInput {...p} value={field.value} onChange={field.onChange} normalize={lower} placeholder="superhero" />}
                />
              )}
            </Field>
            <Field label="Minimum year" error={errors.min_year?.message}>
              {(p) => <Input {...p} {...register('min_year')} inputMode="numeric" placeholder="Any" />}
            </Field>
            <Field label="Maximum year" error={errors.max_year?.message}>
              {(p) => <Input {...p} {...register('max_year')} inputMode="numeric" placeholder="Any" />}
            </Field>
          </div>
          <RulesPreview rules={rules} />
        </section>

        {banner ? (
          <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {banner}
          </p>
        ) : null}
      </form>
    </Dialog>
  )
}
