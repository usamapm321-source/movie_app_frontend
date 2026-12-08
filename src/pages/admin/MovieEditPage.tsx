import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Eye, EyeOff, History, Info, RefreshCw, RotateCcw, Star, Trash2 } from 'lucide-react'
import { ApiError } from '@/api/client'
import { adminMoviesApi } from '@/api/admin'
import { invalidateMovieData, queryKeys, useFacets } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader, Panel } from '@/layouts/AdminLayout'
import { CastEditor } from '@/components/admin/movies/CastEditor'
import { MovieFlags, streamStatus } from '@/components/admin/movies/MovieBits'
import { MovieCategoriesPanel } from '@/components/admin/movies/MovieCategoriesPanel'
import { Button, ButtonLink } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { Badge, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { ImageUpload } from '@/components/ui/ImageUpload'
import { LeaveGuard } from '@/components/ui/LeaveGuard'
import { SaveBar } from '@/components/ui/SaveBar'
import { TagInput } from '@/components/ui/TagInput'
import { Toggle } from '@/components/ui/Toggle'
import { useToast } from '@/components/ui/Toast'
import { errorMessage, fieldErrors } from '@/lib/errors'
import { formatDate, formatNumber, formatRelative, sourceLabel } from '@/lib/format'
import { applyRefreshStreamResponse } from '@/lib/scraper'
import type { AdminMovie, ImageKind, MovieUpdate, ResettableField } from '@/types/admin'

const optionalMediaUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || /^(https?:\/\/|\/)\S+$/.test(v), 'Must be an http(s) URL or uploaded path.')

const optionalHttpUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || /^https?:\/\/\S+$/.test(v), 'Must be an http(s) URL.')

const movieSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(512),
  year: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}$/.test(v), 'Use four digits, e.g. 2024.'),
  rating: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+(\.\d+)?$/.test(v) && Number(v) <= 10), 'A number from 0 to 10.'),
  runtime: z.string().trim().max(32),
  age_rating: z.string().trim().max(32),
  description: z.string().max(20000),
  genres: z.array(z.string().min(1).max(64)).max(30),
  categories: z.array(z.string().regex(/^[a-z0-9_]{1,32}$/, 'Use lowercase letters, digits and _')).max(30),
  cast: z.array(
    z.object({
      name: z.string().optional(),
      role: z.string().optional(),
      photo: z.string().optional(),
    }),
  ),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  admin_notes: z.string().max(10000),
  poster_url: optionalMediaUrl,
  backdrop_url: optionalMediaUrl,
  logo_url: optionalMediaUrl,
  m3u8_url: optionalHttpUrl,
  player_url: optionalHttpUrl,
  page_url: optionalHttpUrl,
  download_url: optionalHttpUrl,
})

type FormValues = z.infer<typeof movieSchema>

function toForm(m: AdminMovie): FormValues {
  return {
    title: m.title,
    year: m.year,
    rating: m.rating,
    runtime: m.runtime,
    age_rating: m.age_rating ?? '',
    description: m.description,
    genres: m.genres ?? [],
    categories: m.categories ?? [],
    cast: (m.cast ?? []).map((c) => ({ name: c.name ?? '', role: c.role ?? '', photo: c.photo ?? '' })),
    is_active: m.is_active,
    is_featured: Boolean(m.is_featured),
    admin_notes: m.admin_notes ?? '',
    poster_url: m.poster_url ?? '',
    backdrop_url: m.backdrop_url ?? '',
    logo_url: m.logo_url ?? '',
    m3u8_url: m.m3u8_url ?? '',
    player_url: m.player_url ?? '',
    page_url: m.page_url ?? '',
    download_url: m.download_url ?? '',
  }
}

const SERVER_FIELDS = Object.keys(movieSchema.shape)

function sourcePreview(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'empty'
  if (Array.isArray(val)) return `${val.length} item(s)`
  const s = String(val)
  return s.length > 80 ? `${s.slice(0, 80)}…` : s
}

function EditedPin({
  field,
  movie,
  resetting,
  onReset,
}: {
  field: ResettableField
  movie: AdminMovie
  resetting: boolean
  onReset: (f: ResettableField) => void
}) {
  if (!movie.edited_fields?.includes(field)) return null
  const orig = movie.source_values?.[field]
  return (
    <span className="inline-flex items-center gap-1.5">
      <span title={orig !== undefined ? `Source value: ${sourcePreview(orig)}` : 'Pinned by admin edit'}>
        <Badge tone="info">Edited</Badge>
      </span>
      <button
        type="button"
        disabled={resetting}
        onClick={() => onReset(field)}
        aria-label={`Reset ${field.replace('_', ' ')}`}
        title={orig !== undefined ? `Reset to source value (${sourcePreview(orig)})` : 'Let scrapers update this field again'}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-fg-muted hover:bg-white/10 hover:text-fg disabled:opacity-50"
      >
        <RotateCcw className="h-3 w-3" /> Reset
      </button>
    </span>
  )
}

export function MovieEditPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const facets = useFacets()

  const movieQuery = useQuery({
    queryKey: queryKeys.adminMovie(id),
    queryFn: ({ signal }) => adminMoviesApi.get(id, signal),
    enabled: Boolean(id),
  })
  const movie = movieQuery.data
  useDocumentTitle(movie ? `Edit ${movie.title}` : 'Edit movie')

  const form = useForm<FormValues>({ resolver: zodResolver(movieSchema) })
  const { register, handleSubmit, control, reset, setError, setValue, watch, formState } = form
  const { errors, isDirty, dirtyFields } = formState

  const loadedIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (!movie) return
    if (loadedIdRef.current !== movie.tmdb_id) {
      reset(toForm(movie))
      loadedIdRef.current = movie.tmdb_id
    } else {
      reset(toForm(movie), { keepDirtyValues: true })
    }
  }, [movie, reset])

  const syncMovie = (updated: AdminMovie) => {
    qc.setQueryData(queryKeys.adminMovie(id), updated)
    invalidateMovieData(qc, id)
  }

  const save = useMutation({
    mutationFn: (body: MovieUpdate) => adminMoviesApi.update(id, body),
    onSuccess: (updated) => {
      syncMovie(updated)
      reset(toForm(updated))
      toast.success('Changes saved.')
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 422) {
        const { fields, other } = fieldErrors(err, SERVER_FIELDS)
        for (const [f, msg] of Object.entries(fields)) {
          setError(f as keyof FormValues, { message: msg })
        }
        if (other.length) toast.error(other.join(' '))
        return
      }
      toast.error(errorMessage(err))
    },
  })

  const resetField = useMutation({
    mutationFn: (field: ResettableField) => adminMoviesApi.update(id, { reset_fields: [field] }),
    onSuccess: (updated, field) => {
      syncMovie(updated)
      const fresh = toForm(updated)
      reset({ ...form.getValues(), [field]: fresh[field as keyof FormValues] }, { keepDirty: false })
      reset(fresh, { keepDirtyValues: true })
      toast.success(`Reset “${field.replace('_', ' ')}” to source value.`)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  const toggleActive = useMutation({
    mutationFn: (active: boolean) => adminMoviesApi.setActive(id, active),
    onSuccess: (updated) => {
      syncMovie(updated)
      setValue('is_active', updated.is_active, { shouldDirty: false })
      toast.success(`Movie is now ${updated.is_active ? 'visible on the site' : 'hidden'}.`)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  const deleteImage = useMutation({
    mutationFn: ({ kind, mode }: { kind: ImageKind; mode: 'reset' | 'remove' }) => adminMoviesApi.deleteImage(id, kind, mode),
    onSuccess: (updated, { kind, mode }) => {
      syncMovie(updated)
      const field = `${kind}_url` as 'poster_url' | 'backdrop_url' | 'logo_url'
      setValue(field, updated[field] ?? '', { shouldDirty: false })
      toast.success(mode === 'reset' ? `${kind} reverted to source image.` : `${kind} removed.`)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  const refreshStream = useMutation({
    mutationFn: () => adminMoviesApi.refreshStream(movie?.tmdb_id || id),
    onSuccess: (res) => {
      qc.setQueryData(queryKeys.adminMovie(id), (prev: AdminMovie | undefined) => applyRefreshStreamResponse(prev, res) as AdminMovie | undefined)
      const hasFullMovie = Boolean(res && typeof res === 'object' && 'tmdb_id' in res)
      invalidateMovieData(qc, hasFullMovie ? undefined : id)
      toast.success('Stream refreshed.')
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 502) {
        toast.error(err.message === 'Something went wrong on the server.' ? 'No stream found at the source (502).' : err.message)
        return
      }
      toast.error(errorMessage(err))
    },
  })

  const [confirmDelete, setConfirmDelete] = useState(false)
  const del = useMutation({
    mutationFn: () => adminMoviesApi.remove(id),
    onSuccess: () => {
      toast.success(`“${movie?.title}” was deleted.`)
      qc.removeQueries({ queryKey: queryKeys.adminMovie(id) })
      invalidateMovieData(qc)
      navigate('/admin/movies', { replace: true })
    },
  })

  const onSubmit = (values: FormValues) => {
    // Send only fields that changed so concurrent scraper updates on other fields remain untouched
    const body: MovieUpdate = {}
    for (const key of Object.keys(dirtyFields) as Array<keyof FormValues>) {
      if (!dirtyFields[key]) continue
      if (key === 'cast') {
        body.cast = values.cast.filter((c) => c.name?.trim() || c.role?.trim() || c.photo?.trim())
      } else {
        ;(body as Record<string, unknown>)[key] = values[key]
      }
    }
    save.mutate(body)
  }

  if (movieQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    )
  }

  if (movieQuery.isError || !movie) {
    const notFound = movieQuery.error instanceof ApiError && movieQuery.error.status === 404
    return notFound ? (
      <EmptyState title="Movie not found" description="It may have been deleted." action={<ButtonLink to="/admin/movies" variant="secondary" size="sm">Back to movies</ButtonLink>} />
    ) : (
      <ErrorState title="Could not load this movie" error={movieQuery.error} onRetry={() => movieQuery.refetch()} />
    )
  }

  const stream = streamStatus(movie)
  const artworkKinds: Array<{ kind: ImageKind; field: 'poster_url' | 'backdrop_url' | 'logo_url'; label: string; aspect: 'poster' | 'backdrop' | 'logo'; hint?: string }> = [
    { kind: 'poster', field: 'poster_url', label: 'Poster', aspect: 'poster' },
    { kind: 'backdrop', field: 'backdrop_url', label: 'Backdrop', aspect: 'backdrop' },
    { kind: 'logo', field: 'logo_url', label: 'Logo', aspect: 'logo', hint: 'Transparent title artwork shown on the home banner.' },
  ]

  const labelWithPin = (text: string, field: ResettableField) => (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>{text}</span>
      <EditedPin field={field} movie={movie} resetting={resetField.isPending} onReset={(f) => resetField.mutate(f)} />
    </span>
  )

  return (
    <>
      <LeaveGuard when={isDirty} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/admin/movies" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" /> Movies
        </Link>
        <Link to={`/admin/audit?target=${encodeURIComponent(`movie:${movie.tmdb_id}`)}`} className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg">
          <History className="h-3.5 w-3.5" /> Audit history
        </Link>
      </div>

      <PageHeader
        title={movie.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge>{sourceLabel(movie.source)}</Badge>
            <span className="font-mono text-xs">ID {movie.tmdb_id}</span>
            <MovieFlags movie={movie} />
          </span>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              loading={toggleActive.isPending}
              onClick={() => toggleActive.mutate(!movie.is_active)}
              icon={movie.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            >
              {movie.is_active ? 'Hide' : 'Show'}
            </Button>
            <ButtonLink to={`/movie/${encodeURIComponent(movie.tmdb_id)}`} variant="outline" size="sm" target="_blank" icon={<ExternalLink className="h-4 w-4" />}>
              View on site
            </ButtonLink>
            <Button
              variant="outline"
              size="sm"
              className="text-red-300 hover:border-red-500/50 hover:bg-red-500/10"
              onClick={() => {
                del.reset()
                setConfirmDelete(true)
              }}
              icon={<Trash2 className="h-4 w-4" />}
            >
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <form id="movie-edit-form" noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <Panel title="Core metadata">
              <p className="mb-4 text-xs text-fg-subtle">
                Edited metadata fields stay pinned when scrapers re-run. Use Reset on any edited field to release it back to the scraper.
              </p>
              <div className="grid gap-5 sm:grid-cols-6">
                <Field label={labelWithPin('Title', 'title')} error={errors.title?.message} className="sm:col-span-6">
                  {(p) => <Input {...p} {...register('title')} />}
                </Field>
                <Field label={labelWithPin('Year', 'year')} error={errors.year?.message} className="sm:col-span-2">
                  {(p) => <Input {...p} {...register('year')} inputMode="numeric" placeholder="2024" />}
                </Field>
                <Field label={labelWithPin('Rating', 'rating')} error={errors.rating?.message} hint="0–10" className="sm:col-span-2">
                  {(p) => <Input {...p} {...register('rating')} inputMode="decimal" placeholder="7.5" />}
                </Field>
                <Field label={labelWithPin('Runtime', 'runtime')} error={errors.runtime?.message} className="sm:col-span-2">
                  {(p) => <Input {...p} {...register('runtime')} placeholder="1h 45m" />}
                </Field>
                <Field label="Age rating" error={errors.age_rating?.message} hint="e.g. PG-13, R, TV-MA" className="sm:col-span-2">
                  {(p) => <Input {...p} {...register('age_rating')} placeholder="PG-13" />}
                </Field>
                <Field label={labelWithPin('Description', 'description')} error={errors.description?.message} className="sm:col-span-6">
                  {(p) => <Textarea {...p} {...register('description')} rows={5} />}
                </Field>
              </div>
            </Panel>

            <Panel title="Status & visibility">
              <div className="grid gap-5 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="is_active"
                  render={({ field }) => (
                    <Toggle
                      checked={Boolean(field.value)}
                      onChange={field.onChange}
                      label="Visible on site"
                      description="Hidden movies return 404 to public visitors and leave browse rows."
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="is_featured"
                  render={({ field }) => (
                    <Toggle
                      checked={Boolean(field.value)}
                      onChange={field.onChange}
                      label={
                        <span className="inline-flex items-center gap-1.5">
                          <Star className="h-3.5 w-3.5 text-gold" /> Featured on home banner
                        </span>
                      }
                      description="Pins this movie into the hero carousel (while playable)."
                    />
                  )}
                />
                <Field label="Admin notes" error={errors.admin_notes?.message} hint="Internal notes only; never shown to viewers." className="sm:col-span-2">
                  {(p) => <Textarea {...p} {...register('admin_notes')} rows={3} placeholder="Internal notes…" />}
                </Field>
              </div>
            </Panel>

            <Panel title="Tags & genres">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label={labelWithPin('Genres', 'genres')}
                  error={errors.genres?.message ?? errors.genres?.find?.((e) => e)?.message}
                  hint="Press Enter or comma to add."
                >
                  {(p) => (
                    <Controller
                      control={control}
                      name="genres"
                      render={({ field }) => <TagInput {...p} value={field.value ?? []} onChange={field.onChange} placeholder="Action, Drama…" suggestions={facets.data?.genres.map((g) => g.name)} />}
                    />
                  )}
                </Field>
                <Field
                  label="Source tags"
                  error={errors.categories?.message ?? errors.categories?.find?.((e) => e)?.message}
                  hint="Scraper tags used by category rules, e.g. popular, anime."
                >
                  {(p) => (
                    <Controller
                      control={control}
                      name="categories"
                      render={({ field }) => (
                        <TagInput
                          {...p}
                          value={field.value ?? []}
                          onChange={field.onChange}
                          normalize={(t) => t.trim().toLowerCase().replace(/\s+/g, '_')}
                          placeholder="popular"
                          suggestions={facets.data?.categories.map((c) => c.name)}
                        />
                      )}
                    />
                  )}
                </Field>
              </div>
            </Panel>

            <Panel title={labelWithPin('Cast', 'cast')}>
              <Controller
                control={control}
                name="cast"
                render={({ field }) => <CastEditor value={field.value ?? []} onChange={field.onChange} />}
              />
            </Panel>

            <Panel title="Artwork">
              <p className="mb-4 text-xs text-fg-subtle">Upload an image file (saves immediately) or paste an external URL below.</p>
              <div className="grid gap-6">
                {artworkKinds.map(({ kind, field, label, aspect, hint }) => (
                  <div key={kind} className="space-y-2 border-b border-ink-700/60 pb-5 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <EditedPin field={field} movie={movie} resetting={resetField.isPending} onReset={(f) => resetField.mutate(f)} />
                    </div>
                    <ImageUpload
                      label={label}
                      aspect={aspect}
                      src={watch(field)}
                      hint={hint}
                      canReset={Boolean(movie.edited_fields?.includes(field) || movie.source_values?.[field] !== undefined)}
                      onUpload={async (file, onProgress) => {
                        const updated = await adminMoviesApi.uploadImage(id, kind, file, { onProgress })
                        syncMovie(updated)
                        setValue(field, updated[field] ?? '', { shouldDirty: false })
                        toast.success(`${label} uploaded.`)
                      }}
                      onRemove={() => deleteImage.mutateAsync({ kind, mode: 'remove' })}
                      onReset={() => deleteImage.mutateAsync({ kind, mode: 'reset' })}
                      disabled={deleteImage.isPending}
                    >
                      <Field label={`${label} URL`} error={errors[field]?.message}>
                        {(p) => <Input {...p} {...register(field)} type="url" placeholder="https://…" />}
                      </Field>
                    </ImageUpload>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Stream & source URLs">
              <p className="mb-4 text-xs text-fg-subtle">Usually managed by scrapers and the stream sweeper.</p>
              <div className="grid gap-4">
                <Field label="Stream URL (m3u8_url)" error={errors.m3u8_url?.message}>
                  {(p) => <Input {...p} {...register('m3u8_url')} type="url" placeholder="https://…" />}
                </Field>
                <Field label="Player URL (player_url)" error={errors.player_url?.message}>
                  {(p) => <Input {...p} {...register('player_url')} type="url" placeholder="https://…" />}
                </Field>
                <Field label="Source page URL (page_url)" error={errors.page_url?.message}>
                  {(p) => <Input {...p} {...register('page_url')} type="url" placeholder="https://…" />}
                </Field>
                <Field label="Download URL (download_url)" error={errors.download_url?.message}>
                  {(p) => <Input {...p} {...register('download_url')} type="url" placeholder="https://…" />}
                </Field>
              </div>
            </Panel>

            <SaveBar dirty={isDirty} saving={save.isPending} form="movie-edit-form" onDiscard={() => reset(toForm(movie))} />
          </form>

          <MovieCategoriesPanel movie={movie} />
        </div>

        <aside className="space-y-6">
          <Panel title="Stream health">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Status</dt>
                <dd>
                  <Badge tone={stream.tone}>{stream.label}</Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Audio tracks</dt>
                <dd className="text-fg-muted">{movie.audio_tracks?.length ?? 0}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Stream failures</dt>
                <dd className="tabular-nums text-fg-muted">{formatNumber(movie.stream_failures ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Last checked</dt>
                <dd className="text-fg-muted" title={movie.checked_at ? formatDate(movie.checked_at, true) : undefined}>
                  {movie.checked_at ? formatRelative(movie.checked_at) : 'Never'}
                </dd>
              </div>
              {movie.check_issues?.length ? (
                <div>
                  <dt className="mb-1 text-fg-subtle">Check issues</dt>
                  <dd className="space-y-1">
                    {movie.check_issues.map((issue, idx) => (
                      <p key={idx} className="rounded bg-red-500/10 px-2 py-1 text-xs text-red-300">
                        {issue}
                      </p>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-4 space-y-2 border-t border-ink-700 pt-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                loading={refreshStream.isPending}
                onClick={() => refreshStream.mutate()}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                {refreshStream.isPending ? 'Refreshing stream...' : 'Refresh stream'}
              </Button>
              {refreshStream.isPending ? (
                <p role="status" className="text-xs text-fg-subtle">
                  Fetching a fresh stream from source (usually 10–40s)...
                </p>
              ) : null}
            </div>
          </Panel>

          <Panel title="Subtitles & stats">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Views</dt>
                <dd className="tabular-nums text-fg-muted">{formatNumber(movie.views ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Subtitles</dt>
                <dd className="text-fg-muted">{movie.subtitles?.length ?? 0} tracks</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Cast entries</dt>
                <dd className="text-fg-muted">{movie.cast?.length ?? 0}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Added</dt>
                <dd className="text-fg-muted">{formatDate(movie.scraped_at, true)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fg-subtle">Updated</dt>
                <dd className="text-fg-muted">{formatDate(movie.updated_at, true)}</dd>
              </div>
              {movie.tmdb_ref ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-subtle">TMDB ref</dt>
                  <dd className="font-mono text-xs text-fg-muted">{movie.tmdb_ref}</dd>
                </div>
              ) : null}
            </dl>
            {movie.subtitles?.length ? (
              <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto border-t border-ink-700 pt-3 text-xs text-fg-muted">
                {movie.subtitles.map((s, idx) => (
                  <li key={`${s.url}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="truncate">{s.language || s.language_code || 'Unknown'}</span>
                    {s.generated || s.auto_generated ? <Badge tone="info">AI</Badge> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-4 flex gap-2 rounded-lg bg-sky-500/10 p-3 text-xs leading-relaxed text-sky-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Admin edits stay pinned across scraper runs until you click Reset.
            </p>
          </Panel>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete movie?"
        description={
          <>
            <strong className="text-fg">{movie.title}</strong> will be removed with its subtitles, subtitle jobs, category links and uploaded images. This cannot be undone.
          </>
        }
        confirmLabel="Delete movie"
        loading={del.isPending}
        error={del.isError ? errorMessage(del.error) : null}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => del.mutate()}
      />
    </>
  )
}
