import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { BUCKET, PREFIX } from './helpers/hls-stream'
import {
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'
import { type RtmpReceiver, startRtmpReceiver } from './helpers/rtmp-receiver'
import {
  expectedSignature,
  startWebhookReceiver,
  type WebhookReceiver,
} from './helpers/webhook-receiver'

/**
 * The livestream hub end to end, every piece real except the outside
 * world: Church Hub's FFmpeg captures the test camera and sends it to
 * YouTube (a local receiver) and, as HLS, to the bucket (FakeS3), with
 * subtitles of what the screens show; a webhook hears the same live events
 * metadata/events.jsonl records, each carrying the YouTube link and the
 * HLS URL.
 */

const STREAM_NAME = 'e2e-hub-youtube-key'
const SECRET = 'e2e-hub-webhook-secret'
const VERSE = 'Fiindcă atât de mult a iubit Dumnezeu lumea'

interface LiveEvent {
  version: number
  id: string
  event: string
  stream: {
    isLive: boolean
    source: string | null
    folder: string | null
    youtubeUrl: string | null
    hlsUrl: string | null
  }
  content: { song: { id: number } | null; text: string }
}

let server: ExtraServer
let api: APIRequestContext
let youtube: MockYouTubeApi
let rtmp: RtmpReceiver
let hook: WebhookReceiver
const s3 = new FakeS3()

test.describe.configure({ mode: 'serial' })
test.setTimeout(300_000)

const hlsStatus = async () =>
  (await (await api.get('/api/livestream/hls/status')).json()).data as {
    state: string
    folder: string | null
    hlsUrl: string | null
    segmentsUploaded: number
  }

const object = (folder: string, path: string) =>
  s3.text(`/${BUCKET}/${PREFIX}/${folder}/${path}`)

const delivered = () =>
  hook.received.map((request) => ({
    request,
    event: JSON.parse(request.body) as LiveEvent,
  }))

test.beforeAll(async () => {
  test.setTimeout(300_000)
  server = new ExtraServer()
  await s3.start()
  rtmp = await startRtmpReceiver(server.dataDir, STREAM_NAME)
  youtube = await startMockYouTubeApi({
    ingestion: {
      rtmpsIngestionAddress: rtmp.ingestionAddress,
      streamName: STREAM_NAME,
    },
  })
  hook = await startWebhookReceiver()
  await server.start({
    YOUTUBE_API_ORIGIN: youtube.origin,
    CHURCH_HUB_TEST_CAMERA: '1',
    CHURCH_HUB_STREAMS_DIR: `${server.dataDir}/streams`,
  })
  api = await server.adminRequest()

  const tokens = await connectYouTube(api, {
    accessToken: 'e2e-access',
    refreshToken: 'e2e-refresh',
    expiresAt: Date.now() + 24 * 3600 * 1000,
    channelName: 'Biserica Adunare',
  })
  expect(tokens.ok()).toBe(true)
  const settings = [
    api.put('/api/livestream/youtube/config', {
      data: {
        titleTemplate: 'Serviciu divin',
        streamKeyId: 'key-main',
        descriptionChapters: false,
      },
    }),
    api.put('/api/livestream/source/config', {
      data: {
        source: 'camera',
        camera: {
          videoDevice: 'test',
          audioDevice: 'test',
          resolution: '720p',
        },
      },
    }),
    api.put('/api/livestream/hls/config', {
      data: {
        isEnabled: true,
        endpoint: s3.endpoint,
        region: '',
        bucket: BUCKET,
        pathPrefix: PREFIX,
        accessKeyId: 'AKIAE2E',
        secretAccessKey: 'e2e-hub-hls-secret',
        publicBaseUrl: `${s3.endpoint}/${BUCKET}`,
      },
    }),
    api.post('/api/webhooks', {
      data: {
        name: 'E2E hub',
        url: hook.url,
        secret: SECRET,
        events: [
          'stream.started',
          'stream.stopped',
          'song.shown',
          'bible.shown',
        ],
      },
    }),
  ]
  for (const response of await Promise.all(settings)) {
    expect(response.ok(), await response.text()).toBe(true)
  }
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await hook?.close()
  await rtmp?.close()
  await youtube?.close()
  await s3.stop()
})

test('one camera stream: YouTube, HLS with subtitles, events.jsonl and webhooks agree', async () => {
  const started = await api.post('/api/livestream/obs/stream/start')
  expect(started.ok(), await started.text()).toBe(true)

  // The HLS is live in the bucket under the stream's own folder.
  await expect
    .poll(async () => (await hlsStatus()).segmentsUploaded, {
      timeout: 90_000,
    })
    .toBeGreaterThanOrEqual(2)
  const { folder, hlsUrl } = await hlsStatus()
  expect(folder).toMatch(/^\d{4}-\d\d-\d\d_\d\d-\d\d_[0-9a-f]{8}$/)
  expect(hlsUrl).toBe(`${s3.endpoint}/${BUCKET}/${PREFIX}/${folder}/index.m3u8`)

  // What the screens show while it runs: a song, then a verse.
  const songs = (await (await api.get('/api/songs?limit=1')).json()).data
    .songs as { id: number }[]
  const songId = songs[0].id
  const shown = await api.post('/api/presentation/temporary-song', {
    data: { songId },
  })
  expect(shown.ok()).toBe(true)
  const song = (await (await api.get(`/api/songs/${songId}`)).json()).data as {
    slides: { content: string }[]
  }
  const songLine = song.slides[0].content
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) as string
  await new Promise((resolve) => setTimeout(resolve, 9_000))
  const verse = await api.post('/api/presentation/temporary-bible', {
    data: {
      verseId: 9016,
      reference: 'Ioan 3:16 - VDC',
      text: VERSE,
      translationAbbreviation: 'VDC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: 15,
    },
  })
  expect(verse.ok()).toBe(true)
  await new Promise((resolve) => setTimeout(resolve, 9_000))

  // YouTube got the camera too.
  expect(rtmp.received()).toBeGreaterThan(100_000)

  const stopped = await api.post('/api/livestream/obs/stream/stop')
  expect(stopped.ok(), await stopped.text()).toBe(true)
  await api.post('/api/presentation/clear-temporary')
  await expect
    .poll(async () => (await hlsStatus()).state, { timeout: 90_000 })
    .toBe('done')
  const dir = folder as string

  // The bucket: master with subtitles, the ended video, subtitles of what
  // was shown, and the events.
  expect(object(dir, 'index.m3u8')).toContain('TYPE=SUBTITLES')
  const video = object(dir, 'video/index.m3u8') ?? ''
  expect(video).toMatch(/#EXT-X-ENDLIST\s*$/)
  const segments = video.match(/segment_\d{5}\.ts/g) ?? []
  expect(segments.length).toBeGreaterThanOrEqual(4)
  for (const name of segments) {
    expect(object(dir, `video/${name}`)?.charCodeAt(0)).toBe(0x47) // TS sync
  }
  const subtitles = (object(dir, 'subtitles/index.m3u8') ?? '').match(
    /segment_\d{5}\.vtt/g,
  )
  const cues = (subtitles ?? [])
    .map((name) => object(dir, `subtitles/${name}`) ?? '')
    .join('\n')
  expect(cues).toContain(songLine)
  expect(cues).toContain(VERSE)
  const full = object(dir, 'subtitles/full.vtt') ?? ''
  expect(full).toContain(songLine)
  expect(full).toContain(VERSE)

  const lines = (object(dir, 'metadata/events.jsonl') ?? '')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as LiveEvent)
  const names = lines.map((line) => line.event)
  expect(names[0]).toBe('stream.started')
  expect(names).toEqual(
    expect.arrayContaining(['song.shown', 'song.hidden', 'bible.shown']),
  )
  expect(names.at(-1)).toBe('stream.stopped')

  // The webhook heard exactly the events it picked, signed, each one the
  // same event (same id) the JSONL keeps, with the links of this stream.
  await expect
    .poll(() => delivered().map(({ event }) => event.event))
    .toEqual(['stream.started', 'song.shown', 'bible.shown', 'stream.stopped'])
  const jsonlById = new Map(lines.map((line) => [line.id, line]))
  for (const { request, event } of delivered()) {
    expect(request.headers['x-churchhub-signature']).toBe(
      expectedSignature(request.body, SECRET),
    )
    expect(request.headers['x-churchhub-event']).toBe(event.event)
    expect(event.version).toBe(1)
    expect(jsonlById.get(event.id)).toEqual(event)
    expect(event.stream).toMatchObject({
      isLive: true,
      source: 'camera',
      folder,
      hlsUrl,
    })
    expect(event.stream.youtubeUrl).toMatch(/^https:\/\/(www\.)?youtu/)
  }
  const songShown = delivered().find(
    ({ event }) => event.event === 'song.shown',
  )
  expect(songShown?.event.content.song?.id).toBe(songId)

  // No secret anywhere in what left the PC.
  for (const path of [
    'metadata/events.jsonl',
    'video/index.m3u8',
    'index.m3u8',
    'subtitles/full.vtt',
  ]) {
    const body = object(dir, path) ?? ''
    for (const secret of [STREAM_NAME, SECRET, 'e2e-hub-hls-secret']) {
      expect(body).not.toContain(secret)
    }
  }
  for (const { request } of delivered()) {
    expect(request.body).not.toContain(STREAM_NAME)
  }
})
