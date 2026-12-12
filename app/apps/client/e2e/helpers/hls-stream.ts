import { join } from 'node:path'
import { type APIRequestContext, expect } from '@playwright/test'

import { connectYouTube } from './connect-youtube'
import { ExtraServer } from './extra-server'
import { FakeS3 } from './fake-s3'
import { type MockObs, startMockObs } from './mock-obs-websocket'
import { type MockYouTubeApi, startMockYouTubeApi } from './mock-youtube-api'

/** The bucket and folder the HLS specs upload to (path-style in FakeS3). */
export const BUCKET = 'church'
export const PREFIX = 'live'

export interface HlsStatus {
  state: 'idle' | 'live' | 'finishing' | 'done'
  folder: string | null
  hlsUrl: string | null
  hasVideo: boolean
  segmentsUploaded: number
  segmentsWaiting: number
  behindSeconds: number
  lastError: string | null
}

/**
 * A server that can stream: its own (ExtraServer, with its streams folder
 * known), YouTube and OBS stood in for, and a FakeS3 bucket. Nothing reaches
 * a real channel or bucket.
 */
export class HlsRig {
  readonly s3 = new FakeS3()
  readonly server = new ExtraServer()
  readonly streamsDir = join(this.server.dataDir, 'streams')
  youtube!: MockYouTubeApi
  obs!: MockObs
  api!: APIRequestContext

  private get env() {
    return {
      YOUTUBE_API_ORIGIN: this.youtube.origin,
      CHURCH_HUB_STREAMS_DIR: this.streamsDir,
    }
  }

  async start(): Promise<void> {
    await this.s3.start()
    this.youtube = await startMockYouTubeApi()
    this.obs = await startMockObs()
    await this.server.start(this.env)
    this.api = await this.server.adminRequest()
    const tokens = await connectYouTube(this.api, {
      accessToken: 'e2e-access',
      refreshToken: 'e2e-refresh',
      expiresAt: Date.now() + 24 * 3600 * 1000,
      channelName: 'Biserica Adunare',
    })
    expect(tokens.ok()).toBe(true)
    await this.api.put('/api/livestream/youtube/config', {
      data: { titleTemplate: 'Serviciu divin', descriptionChapters: false },
    })
    await this.api.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: this.obs.port, password: '' },
    })
    const connected = await this.api.post('/api/livestream/obs/connect')
    expect(connected.ok(), await connected.text()).toBe(true)
  }

  async dispose(): Promise<void> {
    await this.api?.dispose()
    await this.server.stop()
    await this.obs?.close()
    await this.youtube?.close()
    await this.s3.stop()
  }

  /** The settings a form would save, pointed at FakeS3. */
  hlsConfig(isEnabled: boolean) {
    return {
      isEnabled,
      endpoint: this.s3.endpoint,
      region: '',
      bucket: BUCKET,
      pathPrefix: PREFIX,
      accessKeyId: 'AKIAE2E',
      secretAccessKey: 'e2e-hls-secret',
      publicBaseUrl: `${this.s3.endpoint}/${BUCKET}`,
    }
  }

  async status(): Promise<HlsStatus> {
    const res = await this.api.get('/api/livestream/hls/status')
    expect(res.ok()).toBe(true)
    return (await res.json()).data
  }

  /**
   * Presses Start and returns at once with the new stream's folder (from the
   * upload's status, before the 5 s countdown ends), and the start's answer.
   */
  async startStream(): Promise<{ folder: string; started: Promise<void> }> {
    const before = (await this.status()).folder
    const started = this.api
      .post('/api/livestream/obs/stream/start')
      .then(async (res) => expect(res.ok(), await res.text()).toBe(true))
    let folder = before
    await expect
      .poll(async () => (folder = (await this.status()).folder), {
        intervals: [100],
      })
      .not.toBe(before)
    return { folder: folder as string, started }
  }

  async stopStream(): Promise<void> {
    const stopped = await this.api.post('/api/livestream/obs/stream/stop')
    expect(stopped.ok(), await stopped.text()).toBe(true)
  }

  /** Waits until the stopped stream's files are all in the bucket. */
  async uploadDone(timeout = 60_000): Promise<HlsStatus> {
    await expect
      .poll(async () => (await this.status()).state, { timeout })
      .toBe('done')
    return this.status()
  }

  /**
   * Stops the server (a running stream ends with it, like a crash), runs
   * `meanwhile`, and starts it again on the same data.
   */
  async restartServer(meanwhile: () => void): Promise<void> {
    await this.api.dispose()
    await this.server.stop()
    meanwhile()
    await this.server.start(this.env)
    this.api = await this.server.adminRequest()
  }

  /** The stream's object at `path` in the bucket, as text. */
  object(folder: string, path: string): string | undefined {
    return this.s3.text(`/${BUCKET}/${PREFIX}/${folder}/${path}`)
  }

  /** The local HLS folder the stream engine writes for `folder`. */
  hlsDir(folder: string): string {
    return join(this.streamsDir, folder, 'hls')
  }

  /** Shows the library's first song, slide 1; returns its first lyric line. */
  async presentSong(): Promise<string> {
    const songs = (await (await this.api.get('/api/songs?limit=1')).json()).data
      .songs as { id: number }[]
    const songId = songs[0].id
    const shown = await this.api.post('/api/presentation/temporary-song', {
      data: { songId },
    })
    expect(shown.ok()).toBe(true)
    const song = (await (await this.api.get(`/api/songs/${songId}`)).json())
      .data as { slides: { content: string }[] }
    return song.slides[0].content
      .replace(/<[^>]+>/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) as string
  }

  async presentVerse(text: string): Promise<void> {
    const shown = await this.api.post('/api/presentation/temporary-bible', {
      data: {
        verseId: 9016,
        reference: 'Ioan 3:16 - VDC',
        text,
        translationAbbreviation: 'VDC',
        bookName: 'Ioan',
        translationId: 1,
        bookId: 43,
        bookCode: 'JHN',
        chapter: 3,
        currentVerseIndex: 15,
      },
    })
    expect(shown.ok()).toBe(true)
  }

  async clearPresentation(): Promise<void> {
    await this.api.post('/api/presentation/clear-temporary')
  }
}
