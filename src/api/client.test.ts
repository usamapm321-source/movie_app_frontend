import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, LONG_REQUEST_TIMEOUT_MS, apiUrl, messageFromDetail, onUnauthorized, request, upload } from './client'
import { fieldErrors } from '@/lib/errors'
import { mockFetch } from '@/test/utils'

describe('api client', () => {
  it('builds URLs and drops empty params', () => {
    expect(apiUrl('/api/movies', { page: 2, search: '', genre: undefined, has_stream: false })).toBe('/api/movies?page=2&has_stream=false')
  })

  it('sends cookies and JSON', async () => {
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true } }))
    await request('/api/admin/movies/1', { method: 'PATCH', body: { title: 'x' } })
    const [, init] = fetchMock.mock.calls[0]
    expect(init?.credentials).toBe('include')
    expect(init?.body).toBe('{"title":"x"}')
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('turns FastAPI validation errors into readable messages', async () => {
    mockFetch(() => ({ status: 422, body: { detail: [{ loc: ['body', 'rating'], msg: 'Value error, Rating must be a number between 0 and 10.' }] } }))
    await expect(request('/api/admin/movies/1', { method: 'PATCH', body: {} })).rejects.toMatchObject({
      status: 422,
      message: 'Rating must be a number between 0 and 10.',
    })
  })

  it('does not leak raw 5xx bodies', async () => {
    mockFetch(() => ({ status: 502, body: { trace: 'internal stuff' } }))
    await expect(request('/api/movies')).rejects.toMatchObject({ status: 502, message: 'Something went wrong on the server.' })
  })

  it('notifies listeners when a protected call returns 401, but not for public ones', async () => {
    const listener = vi.fn()
    const off = onUnauthorized(listener)
    mockFetch(() => ({ status: 401, body: { detail: 'Authentication required.' } }))
    await expect(request('/api/admin/stats')).rejects.toBeInstanceOf(ApiError)
    expect(listener).toHaveBeenCalledTimes(1)
    await expect(request('/api/auth/login', { method: 'POST', body: {}, authenticated: false })).rejects.toBeInstanceOf(ApiError)
    expect(listener).toHaveBeenCalledTimes(1)
    off()
  })

  it('reports network failures as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(request('/api/movies')).rejects.toMatchObject({ status: 0, isNetwork: true })
  })

  it('extracts messages from every FastAPI detail shape', () => {
    expect(messageFromDetail('Plain', 'f')).toBe('Plain')
    expect(messageFromDetail({ code: 'X', message: 'Structured' }, 'f')).toBe('Structured')
    expect(messageFromDetail(undefined, 'fallback')).toBe('fallback')
  })

  it('allows >=90s for long-running requests and rejects with 408 on timeout', async () => {
    expect(LONG_REQUEST_TIMEOUT_MS).toBeGreaterThanOrEqual(90_000)

    vi.useFakeTimers()
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn((_input: RequestInfo | URL, init: RequestInit = {}) => {
          return new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'))
            })
          })
        }),
      )

      const pending = request('/api/scrape/catalog', { method: 'POST', timeoutMs: 500 })
      const expectation = expect(pending).rejects.toMatchObject({
        status: 408,
        message: 'Request timed out. The server took too long to respond.',
      })
      await vi.advanceTimersByTimeAsync(500)
      await expectation
    } finally {
      vi.useRealTimers()
    }
  })

  it('propagates caller AbortSignal cancellation without treating it as timeout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init: RequestInit = {}) => {
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          })
        })
      }),
    )

    const controller = new AbortController()
    const pending = request('/api/movies', { signal: controller.signal, timeoutMs: 10_000 })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Minimal XMLHttpRequest stand-in: records the request and lets a test answer it. */
class FakeXhr {
  static last: FakeXhr | null = null
  method = ''
  url = ''
  withCredentials = false
  status = 0
  responseText = ''
  headers: Record<string, string> = {}
  body: unknown = null
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  ontimeout: (() => void) | null = null
  onabort: (() => void) | null = null
  constructor() {
    FakeXhr.last = this
  }
  open(method: string, url: string) {
    this.method = method
    this.url = url
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v
  }
  send(body: unknown) {
    this.body = body
  }
  abort() {
    this.onabort?.()
  }
  respond(status: number, body: unknown) {
    this.status = status
    this.responseText = body === undefined ? '' : JSON.stringify(body)
    this.onload?.()
  }
}

describe('multipart requests and uploads', () => {
  it('sends FormData as-is without a JSON content type', async () => {
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true } }))
    const form = new FormData()
    form.append('file', new Blob(['x'], { type: 'image/png' }), 'x.png')
    await request('/api/admin/categories/1/image', { method: 'POST', body: form })
    const [, init] = fetchMock.mock.calls[0]
    expect(init?.body).toBe(form)
    expect((init?.headers as Record<string, string>)['Content-Type']).toBeUndefined()
  })

  it('uploads with credentials, reports progress and resolves with the JSON body', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const progress: number[] = []
    const file = new File(['abc'], 'poster.png', { type: 'image/png' })
    const done = upload<{ poster_url: string }>('/api/admin/movies/42/images/poster', file, { onProgress: (f) => progress.push(f) })
    const xhr = FakeXhr.last!
    expect(xhr.method).toBe('POST')
    expect(xhr.url).toBe('/api/admin/movies/42/images/poster')
    expect(xhr.withCredentials).toBe(true)
    expect((xhr.body as FormData).get('file')).toBeInstanceOf(File)
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 })
    xhr.respond(200, { poster_url: '/media/p.webp' })
    await expect(done).resolves.toEqual({ poster_url: '/media/p.webp' })
    expect(progress).toEqual([0.5, 1])
  })

  it('maps 413 and 415 to readable messages whatever the proxy sends', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File(['abc'], 'big.png', { type: 'image/png' })
    const tooBig = upload('/api/admin/movies/42/images/poster', file)
    FakeXhr.last!.status = 413
    FakeXhr.last!.responseText = '<html>413 Request Entity Too Large</html>'
    FakeXhr.last!.onload?.()
    await expect(tooBig).rejects.toMatchObject({ status: 413, message: 'The file is too large. The limit is 10 MB.' })

    const wrongType = upload('/api/admin/movies/42/images/poster', file)
    FakeXhr.last!.respond(415, { detail: 'cannot identify image file' })
    await expect(wrongType).rejects.toMatchObject({ status: 415, message: expect.stringContaining('JPEG, PNG, WebP or GIF') })
  })

  it('fires the session-ended listeners when an upload answers 401', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const listener = vi.fn()
    const off = onUnauthorized(listener)
    const p = upload('/api/admin/categories/3/image', new File(['a'], 'a.png', { type: 'image/png' }))
    FakeXhr.last!.respond(401, { detail: 'Authentication required.' })
    await expect(p).rejects.toBeInstanceOf(ApiError)
    expect(listener).toHaveBeenCalledTimes(1)
    off()
  })
})

describe('fieldErrors', () => {
  it('maps 422 body locations to fields and keeps the rest', () => {
    const err = new ApiError(422, 'Some values are invalid.', [
      { loc: ['body', 'title'], msg: 'String should have at least 1 character' },
      { loc: ['body', 'year'], msg: 'Value error, Use four digits.' },
      { loc: ['body', 'title'], msg: 'second title error is ignored' },
      { loc: ['body'], msg: 'Extra inputs are not permitted' },
    ])
    expect(fieldErrors(err, ['title', 'year'])).toEqual({
      fields: { title: 'String should have at least 1 character', year: 'Use four digits.' },
      other: ['Extra inputs are not permitted'],
    })
    expect(fieldErrors(new ApiError(409, 'Slug taken'))).toEqual({ fields: {}, other: [] })
  })
})
