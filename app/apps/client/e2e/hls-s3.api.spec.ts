import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { startFakeHlsProducer } from './helpers/fake-hls-producer'
import { BUCKET, HlsRig, PREFIX } from './helpers/hls-stream'

/**
 * HLS & S3 through the API: the bucket's secret stays on the server, and
 * each stream's folder in the bucket (events.jsonl and full.vtt for every
 * source; the video, its playlists and subtitles once the stream engine
 * writes HLS) survives the bucket going down for a while. The stream engine
 * is stood in for by a fake producer writing the local HLS folder.
 */

const rig = new HlsRig()
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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
