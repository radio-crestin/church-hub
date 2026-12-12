import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { startFakeHlsProducer } from './helpers/fake-hls-producer'
import { BUCKET, HlsRig, PREFIX } from './helpers/hls-stream'

/**
 * HLS & S3 through the API: the bucket's secret stays on the server, and
 * each stream's folder in the bucket (events.jsonl and full.vtt for every
 * source; the video, its playlists and subtitles once the stream engine
 * writes HLS) survives the bucket going down or slow, the engine
 * restarting, a key corrected mid-stream and Church Hub itself restarting.
 * The stream engine is stood in for by a fake producer writing the local
 * HLS folder.
 */

const rig = new HlsRig()
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const VERSE = 'Fiindcă atât de mult a iubit Dumnezeu lumea'
const segmentName = (n: number) => `segment_${String(n).padStart(5, '0')}`

/** HLS & S3 on, pointed at the FakeS3 bucket. */
async function enableHls() {
  const saved = await rig.api.put('/api/livestream/hls/config', {
    data: rig.hlsConfig(true),
  })
  expect(saved.ok(), await saved.text()).toBe(true)
}

/** Every segment of the stream is in the bucket, listed by its ended playlist. */
function expectEverySegmentUp(folder: string, count: number) {
  const playlist = rig.object(folder, 'video/index.m3u8') ?? ''
  expect(playlist).toContain('#EXT-X-ENDLIST')
  expect(playlist.match(/segment_\d+\.ts/g)).toEqual(
    Array.from({ length: count }, (_, n) => `${segmentName(n)}.ts`),
  )
  for (let n = 0; n < count; n++) {
    expect(rig.object(folder, `video/${segmentName(n)}.ts`)).toBeDefined()
    expect(rig.object(folder, `subtitles/${segmentName(n)}.vtt`)).toBeDefined()
  }
}

test.describe.configure({ mode: 'serial' })
test.setTimeout(180_000)

test.beforeAll(async () => {
  test.setTimeout(300_000)
  await rig.start()
})

test.afterAll(async () => {
  await rig.dispose()
})

test('the secret key never comes back, and goes to no new endpoint', async () => {
  const saved = await rig.api.put('/api/livestream/hls/config', {
    data: rig.hlsConfig(false),
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  const config = (
    await (await rig.api.get('/api/livestream/hls/config')).json()
  ).data
  expect(config).toMatchObject({ hasSecret: true, isEnabled: false })
  expect(JSON.stringify(config)).not.toContain('e2e-hls-secret')

  // Kept when left empty, for the same endpoint.
  const kept = await rig.api.put('/api/livestream/hls/config', {
    data: { ...rig.hlsConfig(false), secretAccessKey: '' },
  })
  expect(kept.ok()).toBe(true)

  // A new endpoint without the secret again is refused, and so is its test.
  const elsewhere = {
    ...rig.hlsConfig(false),
    endpoint: 'http://127.0.0.1:9',
    secretAccessKey: '',
  }
  const moved = await rig.api.put('/api/livestream/hls/config', {
    data: elsewhere,
  })
  expect(moved.status()).toBe(400)
  expect((await moved.json()).error).toMatch(/endpoint/)
  const tried = await rig.api.post('/api/livestream/hls/test', {
    data: elsewhere,
  })
  expect(tried.status()).toBe(400)

  // The public URL goes into every event and playlist: no credentials in it.
  const withCredentials = await rig.api.put('/api/livestream/hls/config', {
    data: {
      ...rig.hlsConfig(false),
      publicBaseUrl: `http://user:e2e-hls-secret@127.0.0.1:9/${BUCKET}`,
    },
  })
  expect(withCredentials.status()).toBe(400)

  const test = await rig.api.post('/api/livestream/hls/test', {
    data: { ...rig.hlsConfig(false), secretAccessKey: '' },
  })
  expect((await test.json()).data).toEqual({ success: true })
})

test('with HLS & S3 off, a stream uploads nothing', async () => {
  await rig.api.put('/api/livestream/hls/config', {
    data: rig.hlsConfig(false),
  })
  const before = rig.s3.writes.length
  const started = await rig.api.post('/api/livestream/obs/stream/start')
  expect(started.ok()).toBe(true)
  await rig.presentSong()
  await sleep(2500)
  await rig.stopStream()
  await sleep(2500)
  expect(rig.s3.writes.slice(before)).toEqual([])
  expect((await rig.status()).state).toBe('idle')
})

test('an OBS → YouTube stream gets its events and full subtitles, no video', async () => {
  await rig.api.put('/api/livestream/hls/config', {
    data: rig.hlsConfig(true),
  })
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  await started
  const lyric = await rig.presentSong()
  await sleep(1500)
  await rig.stopStream()
  const status = await rig.uploadDone()
  expect(status).toMatchObject({ folder, hasVideo: false, hlsUrl: null })

  const lines = (rig.object(folder, 'metadata/events.jsonl') ?? '')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  for (const line of lines) expect(line.version).toBe(1)
  const names = lines.map((line) => line.event)
  expect(names[0]).toBe('stream.started')
  expect(names).toContain('song.shown')
  expect(names.at(-1)).toBe('stream.stopped')
  expect(lines[0].stream).toMatchObject({
    folder,
    source: 'obs-direct',
    hlsUrl: null,
    youtubeUrl: expect.stringMatching(/youtu/),
  })
  const full = rig.object(folder, 'subtitles/full.vtt') ?? ''
  expect(full).toMatch(/^WEBVTT\n/)
  expect(full).toContain(lyric)
  expect(full).not.toContain('X-TIMESTAMP-MAP')
  expect(rig.object(folder, 'video/index.m3u8')).toBeUndefined()
  expect(rig.object(folder, 'index.m3u8')).toBeUndefined()
})

test('with S3 down for a while, every segment still goes up, in order', async () => {
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  await expect
    .poll(async () => (await rig.status()).segmentsUploaded)
    .toBeGreaterThanOrEqual(1)

  rig.s3.writeStatus = 503
  await expect
    .poll(async () => (await rig.status()).segmentsWaiting, {
      timeout: 15_000,
    })
    .toBeGreaterThanOrEqual(2)
  const down = await rig.status()
  expect(down.lastError).toMatch(/503/)
  expect(down.behindSeconds).toBeGreaterThanOrEqual(4)
  rig.s3.writeStatus = null

  await sleep(3000)
  producer.stop()
  await rig.stopStream()
  const done = await rig.uploadDone()
  expect(done.segmentsWaiting).toBe(0)
  expect(done.segmentsUploaded).toBe(producer.segments)

  const key = (path: string) => `/${BUCKET}/${PREFIX}/${folder}/${path}`
  const names = Array.from(
    { length: producer.segments },
    (_, n) => `segment_${String(n).padStart(5, '0')}`,
  )
  const order = rig.s3.writes.map((write) => write.path)
  const segmentWrites = order.filter((path) => path.endsWith('.ts'))
  expect(segmentWrites).toEqual(names.map((name) => key(`video/${name}.ts`)))
  for (const name of names) {
    expect(rig.s3.cacheControl.get(key(`video/${name}.ts`))).toBe(
      'public, max-age=31536000, immutable',
    )
    expect(rig.s3.contentType.get(key(`video/${name}.ts`))).toBe('video/mp2t')
  }

  // No playlist ever listed a segment the bucket didn't have yet.
  rig.s3.writes.forEach((write, index) => {
    if (!write.path.endsWith('/video/index.m3u8')) return
    const listed = write.body.toString().match(/segment_\d+\.ts/g) ?? []
    const before = new Set(order.slice(0, index))
    for (const name of listed) expect(before).toContain(key(`video/${name}`))
  })
  const playlist = rig.object(folder, 'video/index.m3u8') ?? ''
  expect(playlist).toContain('#EXT-X-ENDLIST')
  expect(playlist.match(/segment_\d+\.ts/g)).toHaveLength(producer.segments)
  expect(rig.s3.contentType.get(key('video/index.m3u8'))).toBe(
    'application/vnd.apple.mpegurl',
  )
  expect(rig.s3.cacheControl.get(key('video/index.m3u8'))).toBe('no-cache')
  // Uploaded segments leave this PC.
  expect(existsSync(rig.hlsDir(folder))).toBe(false)
})

test('a slow bucket with a backlog at Stop still ends with every segment', async () => {
  test.setTimeout(240_000)
  await enableHls()
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder), {
    segmentSeconds: 0.5,
  })
  // Each request takes 0.3 s: the segments pile up here.
  rig.s3.latencyMs = 300
  await started
  await sleep(4000)
  await rig.stopStream()
  // The engine goes on writing well past Stop + 15 s, then ends its
  // playlist: nothing it wrote may be lost to a stale read of it.
  await sleep(20_000)
  producer.stop()
  const before = rig.s3.writes.length
  const done = await rig.uploadDone(150_000)
  rig.s3.latencyMs = 0

  expect(done.segmentsUploaded).toBe(producer.segments)
  expectEverySegmentUp(folder, producer.segments)
  // While it caught up, viewers' playlist moved on: written more than once.
  const listings = rig.s3.writes
    .slice(before)
    .filter((write) => write.path.endsWith(`/${folder}/video/index.m3u8`))
  expect(listings.length).toBeGreaterThan(1)
  expect(existsSync(rig.hlsDir(folder))).toBe(false)
})

test('after the engine restarts, the subtitles follow its new timestamps', async () => {
  await enableHls()
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  await sleep(1000)
  producer.restart(5_000_000)
  await sleep(4500)
  await rig.presentVerse(VERSE)
  const verseAt = Date.now()
  await sleep(4500)
  producer.stop()
  await rig.stopStream()
  await rig.uploadDone()

  const video = rig.object(folder, 'video/index.m3u8') ?? ''
  const subtitles = rig.object(folder, 'subtitles/index.m3u8') ?? ''
  expect(subtitles).toContain('#EXT-X-DISCONTINUITY')
  // The run after the restart: its first segment, start and wall clock.
  const entries = video.match(/segment_\d+\.ts/g) ?? []
  const [firstRun] = video.split('#EXT-X-DISCONTINUITY')
  const runStart = (firstRun.match(/segment_\d+\.ts/g) ?? []).length
  expect(runStart).toBeGreaterThan(0)
  expect(runStart).toBeLessThan(entries.length)
  const pdt = [...video.matchAll(/#EXT-X-PROGRAM-DATE-TIME:(.+)/g)].map((m) =>
    Date.parse(m[1]),
  )
  const localStart = runStart * 2
  for (let n = 0; n < entries.length; n++) {
    const vtt = rig.object(folder, `subtitles/${segmentName(n)}.vtt`) ?? ''
    expect(vtt.split('\n')[1]).toBe(
      n < runStart
        ? 'X-TIMESTAMP-MAP=MPEGTS:126000,LOCAL:00:00:00.000'
        : `X-TIMESTAMP-MAP=MPEGTS:5000000,LOCAL:00:00:${String(localStart).padStart(2, '0')}.000`,
    )
  }
  // The verse's cue is as far into the new run as it came on screen.
  const cue = vttCueOf(folder, entries.length, VERSE)
  expect(cue - localStart).toBeGreaterThan((verseAt - pdt[runStart]) / 1000 - 1)
  expect(cue - localStart).toBeLessThan((verseAt - pdt[runStart]) / 1000 + 0.5)
})

test('keys corrected during the stream are taken without restarting it', async () => {
  rig.s3.acceptedAccessKey = 'AKIAE2E'
  await rig.api.put('/api/livestream/hls/config', {
    data: { ...rig.hlsConfig(true), accessKeyId: 'AKIAWRONG' },
  })
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  await expect
    .poll(async () => (await rig.status()).lastError, { timeout: 15_000 })
    .toMatch(/403/)

  // The right key, same bucket and folder: the saved secret stays.
  const fixed = await rig.api.put('/api/livestream/hls/config', {
    data: { ...rig.hlsConfig(true), secretAccessKey: '' },
  })
  expect(fixed.ok()).toBe(true)
  await expect
    .poll(async () => (await rig.status()).segmentsUploaded, {
      timeout: 30_000,
    })
    .toBeGreaterThan(0)
  producer.stop()
  await rig.stopStream()
  const done = await rig.uploadDone()
  rig.s3.acceptedAccessKey = null
  expect(done.segmentsUploaded).toBe(producer.segments)
  expectEverySegmentUp(folder, producer.segments)
})

test('a stream cut short by a restart is finished at the next start', async () => {
  await enableHls()
  await rig.clearPresentation()
  const { folder, started } = await rig.startStream()
  const producer = startFakeHlsProducer(rig.hlsDir(folder))
  await started
  await rig.presentVerse(VERSE)
  await expect
    .poll(async () => (await rig.status()).segmentsUploaded)
    .toBeGreaterThanOrEqual(1)
  // The bucket goes down; segments wait here; then Church Hub and the
  // engine stop at once, its playlist never ended.
  rig.s3.writeStatus = 503
  await sleep(4500)
  producer.kill()
  await rig.restartServer(() => {
    rig.s3.writeStatus = null
  })

  await expect
    .poll(async () => (await rig.status()).folder, { timeout: 30_000 })
    .toBe(folder)
  const done = await rig.uploadDone()
  expect(done.segmentsUploaded).toBe(producer.segments)
  expectEverySegmentUp(folder, producer.segments)
  const events = (rig.object(folder, 'metadata/events.jsonl') ?? '')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line).event)
  expect(events).toEqual(
    expect.arrayContaining(['stream.started', 'bible.shown']),
  )
  expect(rig.object(folder, 'subtitles/full.vtt')).toContain(VERSE)
  expect(existsSync(rig.hlsDir(folder))).toBe(false)
})

/** When `text` first shows in the stream's subtitles segments (seconds). */
function vttCueOf(folder: string, count: number, text: string): number {
  const starts: number[] = []
  for (let n = 0; n < count; n++) {
    const vtt = rig.object(folder, `subtitles/${segmentName(n)}.vtt`) ?? ''
    for (const match of vtt.matchAll(
      /(\d\d):(\d\d):(\d\d\.\d{3}) --> [^\n]+\n([^\n]+)/g,
    )) {
      const [, h, m, s, cueText] = match
      if (cueText.includes(text)) starts.push(+h * 3600 + +m * 60 + +s)
    }
  }
  return Math.min(...starts)
}
