import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import {
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'
import { type RtmpReceiver, startRtmpReceiver } from './helpers/rtmp-receiver'
import { selectOption } from './helpers/select-option'

/**
 * The Camera source: Church Hub's FFmpeg captures a camera (FFmpeg's test
 * pattern here, CHURCH_HUB_TEST_CAMERA) and, with no OBS, sends it to
 * YouTube (a local RTMP receiver standing in for its ingestion) and to the
 * stream's local HLS folder, which Stop ends with EXT-X-ENDLIST.
 */

const STREAM_NAME = 'e2e-youtube-stream-key'

let youtube: MockYouTubeApi
let receiver: RtmpReceiver
let server: ExtraServer
let api: APIRequestContext

test.describe.configure({ mode: 'serial' })
test.setTimeout(240_000)

const streamsDir = () => join(server.dataDir, 'streams')
/** While it exists, the test camera gives no picture (testCamera.ts). */
const stallFile = () => join(server.dataDir, 'test-camera-stalled')
/** The running stream's FFmpeg pid, kept next to the database. */
const pidFile = () => join(server.dataDir, 'stream-engine.pid')

/** The stream engine's status (GET /api/livestream/source/status). */
const engine = async () =>
  (await (await api.get('/api/livestream/source/status')).json()).data

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** The stream's local HLS folder (its only folder in the streams folder). */
function hlsDir(): string {
  const [folder] = existsSync(streamsDir()) ? readdirSync(streamsDir()) : []
  return folder ? join(streamsDir(), folder, 'hls') : ''
}

const playlist = () => {
  const file = join(hlsDir(), 'index.m3u8')
  return hlsDir() && existsSync(file) ? readFileSync(file, 'utf8') : ''
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  server = new ExtraServer()
  receiver = await startRtmpReceiver(server.dataDir, STREAM_NAME)
  youtube = await startMockYouTubeApi({
    ingestion: {
      rtmpsIngestionAddress: receiver.ingestionAddress,
      streamName: STREAM_NAME,
    },
  })
  await server.start({
    YOUTUBE_API_ORIGIN: youtube.origin,
    CHURCH_HUB_TEST_CAMERA: '1',
    CHURCH_HUB_STREAMS_DIR: streamsDir(),
    CHURCH_HUB_TEST_CAMERA_STALL_FILE: stallFile(),
  })
  api = await server.adminRequest()
  const tokens = await connectYouTube(api, {
    accessToken: 'e2e-access',
    refreshToken: 'e2e-refresh',
    expiresAt: Date.now() + 24 * 3600 * 1000,
    channelName: 'Biserica Adunare',
  })
  expect(tokens.ok()).toBe(true)
  await api.put('/api/livestream/youtube/config', {
    data: { titleTemplate: 'Serviciu divin', streamKeyId: 'key-main' },
  })
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await receiver?.close()
  await youtube?.close()
})

test('a camera streams to YouTube and the local HLS, with no OBS', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()

  // Pick the source and the camera on the Stream source page.
  await page.goto('/settings/livestream/source')
  await page.getByTestId('stream-source-camera').click()
  await expect(page.getByTestId('stream-source-camera')).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(page.getByTestId('stream-source-camera-settings')).toBeVisible()
  await selectOption(page.getByTestId('camera-video-device'), 'test')
  await selectOption(page.getByTestId('camera-audio-device'), 'test')
  await selectOption(page.getByTestId('camera-resolution'), '720p')
  // The encoder in use: a hardware one where the machine has it.
  await expect(page.getByTestId('video-encoder')).toHaveAttribute(
    'data-encoder',
    /^h264_|^libx264$/,
  )
  const savedConfig = async () =>
    (await (await api.get('/api/livestream/source/config')).json()).data
  await expect.poll(savedConfig).toMatchObject({
    source: 'camera',
    camera: {
      videoDevice: 'test',
      audioDevice: 'test',
      resolution: '720p',
      // The bitrate left at 1080p's usual value follows to 720p's.
      videoBitrateKbps: 2500,
    },
  })

  // Start it on the Live Stream page, as the operator does.
  await page.goto('/livestream')
  await page
    .getByRole('button', { name: /^(Start livestream|Pornește transmisiunea)/ })
    .click()
  const status = page.getByTestId('stream-source-status')
  await expect(status).toHaveAttribute('data-receiving', 'true', {
    timeout: 60_000,
  })
  await expect(status).toHaveAttribute('data-youtube', 'true')
  // A page opened mid-stream shows it live too, with no OBS to say so.
  const later = await context.newPage()
  await later.goto('/livestream')
  await expect(
    later.getByRole('button', {
      name: /^(Stop livestream|Oprește transmisiunea)/,
    }),
  ).toBeVisible()
  await later.close()

  // The HLS: segments, listed once complete, each with its wall-clock time.
  await expect
    .poll(() => (playlist().match(/segment_\d{5}\.ts/g) ?? []).length, {
      timeout: 60_000,
    })
    .toBeGreaterThanOrEqual(2)
  expect(playlist()).toContain('#EXT-X-PLAYLIST-TYPE:EVENT')
  expect(playlist()).toMatch(/#EXT-X-PROGRAM-DATE-TIME:\d{4}-\d\d-\d\dT/)
  expect(playlist()).not.toContain('#EXT-X-ENDLIST')
  // YouTube got the stream too.
  await expect
    .poll(() => receiver.received(), { timeout: 30_000 })
    .toBeGreaterThan(100_000)

  // The session is the YouTube broadcast's.
  expect(hlsDir()).toMatch(/\d{4}-\d\d-\d\d_\d\d-\d\d_[0-9a-f]{8}/)
  expect(await engine()).toMatchObject({
    running: true,
    source: 'camera',
    youtube: true,
    receiving: true,
  })

  await page
    .getByRole('button', { name: /^(Stop livestream|Oprește transmisiunea)/ })
    .click()
  await expect(status).toHaveCount(0, { timeout: 30_000 })
  await expect.poll(playlist).toMatch(/#EXT-X-ENDLIST\n$/)
  expect(
    youtube.requests.some(
      (r) =>
        r.path === '/youtube/v3/liveBroadcasts' &&
        r.method === 'POST' &&
        r.body.includes('Serviciu divin'),
    ),
  ).toBe(true)
  await context.close()

  // The stream key never leaves the server, not even in its logs.
  for (const path of ['config', 'status']) {
    const body = await (await api.get(`/api/livestream/source/${path}`)).text()
    expect(body).not.toContain(STREAM_NAME)
  }
  expect(server.log).not.toContain(STREAM_NAME)
})

test('Stop during the countdown or the camera start leaves no FFmpeg, and Start works after', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await page.goto('/livestream')
  const start = () =>
    page
      .getByRole('button', {
        name: /^(Start livestream|Pornește transmisiunea)/,
      })
      .click()
  /** The Start button, while starting, asks to cancel; the user agrees. */
  const cancel = async () => {
    await page.getByRole('button', { name: /^(Starting|Se pornește)/ }).click()
    await page
      .getByTestId('cancel-start-dialog')
      .getByRole('button', {
        name: /^(Stop livestream|Oprește transmisiunea)$/,
      })
      .click()
  }
  const received = receiver.received()

  // Stop during YouTube's countdown: FFmpeg never starts, not even after.
  await start()
  await expect(
    page.getByText(/^(Waiting to start|Se așteaptă pornirea transmisiunii)/),
  ).toBeVisible()
  // The countdown in the page's language, never the server's English.
  await expect(page.getByTestId('stream-start-countdown')).toHaveText(
    /^(Starts in [1-5] s|Pornește în [1-5] s)$/,
  )
  await cancel()
  await expect(
    page.getByRole('button', {
      name: /^(Start livestream|Pornește transmisiunea)/,
    }),
  ).toBeVisible()
  await page.waitForTimeout(7_000)
  expect(await engine()).toMatchObject({ running: false })
  expect(existsSync(pidFile())).toBe(false)
  expect(receiver.received()).toBe(received)

  // Stop while FFmpeg waits for the camera's first picture: it is stopped.
  writeFileSync(stallFile(), '')
  await start()
  // After YouTube's countdown, FFmpeg runs and waits for the picture.
  await expect
    .poll(async () => (await engine()).running, { timeout: 30_000 })
    .toBe(true)
  await expect.poll(() => existsSync(pidFile())).toBe(true)
  const pid = Number(readFileSync(pidFile(), 'utf8'))
  expect(isAlive(pid)).toBe(true)
  await cancel()
  await expect.poll(async () => (await engine()).running).toBe(false)
  await expect.poll(() => isAlive(pid)).toBe(false)
  expect(existsSync(pidFile())).toBe(false)
  // No further attempt starts once it is stopped.
  await page.waitForTimeout(3_000)
  expect(await engine()).toMatchObject({ running: false })
  expect(existsSync(pidFile())).toBe(false)

  // The next Start works.
  rmSync(stallFile())
  await start()
  const status = page.getByTestId('stream-source-status')
  await expect(status).toHaveAttribute('data-receiving', 'true', {
    timeout: 60_000,
  })
  await page
    .getByRole('button', { name: /^(Stop livestream|Oprește transmisiunea)/ })
    .click()
  await expect(status).toHaveCount(0, { timeout: 30_000 })
  expect(await engine()).toMatchObject({ running: false })
  await context.close()
})

test('with YouTube signed out, the camera streams to the HLS only', async () => {
  await api.delete('/api/livestream/youtube/logout')
  const before = new Set(readdirSync(streamsDir()))
  const received = receiver.received()

  const started = await api.post('/api/livestream/obs/stream/start')
  expect(started.ok(), await started.text()).toBe(true)
  const status = (await (await api.get('/api/livestream/source/status')).json())
    .data
  expect(status).toMatchObject({ running: true, youtube: false })

  const folder = readdirSync(streamsDir()).find((f) => !before.has(f))
  expect(folder).toBeTruthy()
  const file = join(streamsDir(), folder as string, 'hls', 'index.m3u8')
  await expect
    .poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : ''), {
      timeout: 60_000,
    })
    .toMatch(/segment_00000\.ts/)

  const stopped = await api.post('/api/livestream/obs/stream/stop')
  expect(stopped.ok(), await stopped.text()).toBe(true)
  expect(readFileSync(file, 'utf8')).toMatch(/#EXT-X-ENDLIST\n$/)
  expect(receiver.received()).toBe(received)
})

test('a crashed FFmpeg starts again and the playlist goes on, no segment name used twice', async () => {
  const before = new Set(readdirSync(streamsDir()))
  const started = await api.post('/api/livestream/obs/stream/start')
  expect(started.ok(), await started.text()).toBe(true)
  const folder = readdirSync(streamsDir()).find((f) => !before.has(f))
  const file = join(streamsDir(), folder as string, 'hls', 'index.m3u8')
  const playlistNow = () => (existsSync(file) ? readFileSync(file, 'utf8') : '')
  const listed = () => playlistNow().match(/segment_\d{5}\.ts/g) ?? []
  await expect
    .poll(() => listed().length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(2)

  // FFmpeg dies mid-stream; the engine starts it again on the same playlist.
  const pid = Number(readFileSync(pidFile(), 'utf8'))
  process.kill(pid, 'SIGKILL')
  const atCrash = listed().length
  await expect
    .poll(async () => (await engine()).restarts, { timeout: 30_000 })
    .toBe(1)
  await expect
    .poll(() => listed().length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(atCrash + 2)
  expect(Number(readFileSync(pidFile(), 'utf8'))).not.toBe(pid)

  // Numbering goes on: each name once, in order (the bucket's segments are
  // never overwritten), and one DISCONTINUITY where it started again.
  const names = listed()
  expect(new Set(names).size).toBe(names.length)
  const numbers = names.map((name) => Number(name.slice(8, 13)))
  expect(numbers).toEqual(numbers.map((_, i) => i))
  expect(playlistNow().match(/#EXT-X-DISCONTINUITY\n/g)).toHaveLength(1)
  expect(playlistNow()).not.toContain('#EXT-X-ENDLIST')

  const stopped = await api.post('/api/livestream/obs/stream/stop')
  expect(stopped.ok(), await stopped.text()).toBe(true)
  expect(playlistNow()).toMatch(/#EXT-X-ENDLIST\n$/)
})

test('the server exiting ends a camera stream properly: playlist and YouTube broadcast', async () => {
  const tokens = await connectYouTube(api, {
    accessToken: 'e2e-access',
    refreshToken: 'e2e-refresh',
    expiresAt: Date.now() + 24 * 3600 * 1000,
    channelName: 'Biserica Adunare',
  })
  expect(tokens.ok()).toBe(true)
  const before = new Set(readdirSync(streamsDir()))
  const started = await api.post('/api/livestream/obs/stream/start')
  expect(started.ok(), await started.text()).toBe(true)
  const folder = readdirSync(streamsDir()).find((f) => !before.has(f))
  const file = join(streamsDir(), folder as string, 'hls', 'index.m3u8')
  await expect
    .poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : ''), {
      timeout: 60_000,
    })
    .toMatch(/segment_00000\.ts/)
  const pid = Number(readFileSync(pidFile(), 'utf8'))

  // As the desktop app quits: the shell asks the server to shut down.
  await server.stop()
  expect(readFileSync(file, 'utf8')).toMatch(/#EXT-X-ENDLIST\n$/)
  expect(isAlive(pid)).toBe(false)
  expect(
    youtube.requests.some(
      (r) =>
        r.path === '/youtube/v3/liveBroadcasts/transition' &&
        r.query.get('broadcastStatus') === 'complete',
    ),
  ).toBe(true)
})
