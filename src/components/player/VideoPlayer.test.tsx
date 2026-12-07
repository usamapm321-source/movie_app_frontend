import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VideoPlayer } from './VideoPlayer'

const hlsInstances: Array<{
  config: Record<string, unknown>
  handlers: Record<string, (event: string, data?: unknown) => void>
  loadedUrl: string
  startLoad: ReturnType<typeof vi.fn>
  destroy: ReturnType<typeof vi.fn>
}> = []

vi.mock('hls.js/light', () => {
  class MockHls {
    static isSupported = () => true
    static Events = {
      MANIFEST_PARSED: 'hlsManifestParsed',
      LEVEL_SWITCHED: 'hlsLevelSwitched',
      ERROR: 'hlsError',
    }
    static ErrorTypes = {
      MEDIA_ERROR: 'mediaError',
      NETWORK_ERROR: 'networkError',
    }
    config: Record<string, unknown>
    handlers: Record<string, (event: string, data?: unknown) => void> = {}
    loadedUrl = ''
    currentLevel = -1
    autoLevelEnabled = true
    loadingEnabled = true
    startLoad = vi.fn()
    destroy = vi.fn()
    recoverMediaError = vi.fn()

    constructor(config: Record<string, unknown>) {
      this.config = config
      hlsInstances.push(this)
    }
    on(event: string, cb: (event: string, data?: unknown) => void) {
      this.handlers[event] = cb
    }
    loadSource(url: string) {
      this.loadedUrl = url
    }
    attachMedia() {}
  }
  return { default: MockHls }
})

function stubTrackModes(container: HTMLElement) {
  const trackEls = Array.from(container.querySelectorAll('track'))
  const tracks = trackEls.map((el) => {
    const trackObj = { mode: 'disabled' as TextTrackMode }
    Object.defineProperty(el, 'track', { configurable: true, get: () => trackObj })
    return trackObj
  })
  return tracks
}

beforeEach(() => {
  hlsInstances.length = 0
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperty(this, 'paused', { configurable: true, value: false })
    this.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperty(this, 'paused', { configurable: true, value: true })
    this.dispatchEvent(new Event('pause'))
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('VideoPlayer', () => {
  it('switches audio tracks while preserving timestamp, playback state, and playbackRate', async () => {
    const { container } = render(
      <VideoPlayer
        title="Multi-audio Movie"
        sources={[{ url: '/api/movies/42/play.m3u8', label: 'Default' }]}
        audioTracks={[
          {
            key: 'en-0',
            language: 'English',
            languageCode: 'en',
            isDefault: true,
            sources: [{ url: '/api/movies/42/play.m3u8?lang=en', label: 'English' }],
          },
          {
            key: 'hi-1',
            language: 'Hindi',
            languageCode: 'hi',
            isDefault: false,
            sources: [{ url: '/api/movies/42/play.m3u8?lang=hi', label: 'Hindi' }],
          },
        ]}
      />,
    )

    const video = container.querySelector('video')!
    Object.defineProperty(video, 'duration', { configurable: true, value: 600 })
    Object.defineProperty(video, 'paused', { configurable: true, writable: true, value: true })

    await waitFor(() => expect(hlsInstances).toHaveLength(1))
    expect(hlsInstances[0].loadedUrl).toBe('/api/movies/42/play.m3u8?lang=en')

    // Start playback
    await userEvent.click(screen.getByRole('button', { name: 'Play Multi-audio Movie' }))
    await act(async () => {
      hlsInstances[0].handlers.hlsManifestParsed?.('hlsManifestParsed', { levels: [] })
    })

    // Set playback speed to 1.5x via Settings (visible even with 0 subtitle tracks and 1 quality level)
    await userEvent.click(screen.getByRole('button', { name: 'Playback settings' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: '1.5x' }))
    expect(video.playbackRate).toBe(1.5)

    // Advance currentTime to 125s and switch audio to Hindi
    video.currentTime = 125
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Hindi' }))

    await waitFor(() => expect(hlsInstances).toHaveLength(2))
    expect(hlsInstances[1].loadedUrl).toBe('/api/movies/42/play.m3u8?lang=hi')
    expect(hlsInstances[1].config.startPosition).toBe(125)

    // Simulate manifest parsed & loadedmetadata on the new stream at currentTime=0
    video.currentTime = 0
    video.playbackRate = 1
    await act(async () => {
      hlsInstances[1].handlers.hlsManifestParsed?.('hlsManifestParsed', { levels: [] })
      fireEvent(video, new Event('loadedmetadata'))
    })

    expect(video.currentTime).toBe(125)
    expect(video.playbackRate).toBe(1.5)
    expect(video.play).toHaveBeenCalled()
  })

  it('toggles English subtitles by default and supports filtering subtitle tracks', async () => {
    const { container } = render(
      <VideoPlayer
        title="Subtitled Movie"
        sources={[{ url: '/api/movies/9/play.m3u8', label: 'Default' }]}
        tracks={[
          { src: '/api/subtitles/9/0', label: 'Spanish', srcLang: 'es' },
          { src: '/api/subtitles/9/1', label: 'Hindi', srcLang: 'hi' },
          { src: '/api/subtitles/9/2', label: 'English', srcLang: 'en' },
        ]}
      />,
    )

    const trackObjs = stubTrackModes(container)
    await waitFor(() => expect(hlsInstances).toHaveLength(1))

    await userEvent.click(screen.getByRole('button', { name: 'Play Subtitled Movie' }))

    // Quick CC toggle picks English (index 2) instead of index 0 (Spanish)
    await userEvent.click(screen.getByRole('button', { name: 'Turn on subtitles' }))
    expect(trackObjs[2].mode).toBe('showing')
    expect(trackObjs[0].mode).toBe('disabled')

    // Turn off via 'c' shortcut, then back on via 'c' -> still picks English
    const region = screen.getByRole('region', { name: 'Video player: Subtitled Movie' })
    fireEvent.keyDown(region, { key: 'c' })
    expect(trackObjs.every((t) => t.mode === 'disabled')).toBe(true)
    fireEvent.keyDown(region, { key: 'c' })
    expect(trackObjs[2].mode).toBe('showing')

    // Open dedicated Subtitles popover and filter for Hindi
    await userEvent.click(screen.getByRole('button', { name: 'Choose subtitle track' }))
    const filterInput = screen.getByLabelText('Filter subtitles')
    await userEvent.type(filterInput, 'hin')

    expect(screen.queryByRole('menuitemradio', { name: 'Spanish' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Hindi' }))
    expect(trackObjs[1].mode).toBe('showing')
    expect(trackObjs[2].mode).toBe('disabled')
  })
})
