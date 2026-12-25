// Not for the repo: opens every page for a look and films the demo video.
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type Browser,
  expect as baseExpect,
  type Page,
  test,
} from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { freePort } from './helpers/free-port'
import { BUCKET, HlsRig, PREFIX } from './helpers/hls-stream'
import { killAndWait } from './helpers/kill-and-wait'
import { startMockObs } from './helpers/mock-obs-websocket'
import { startMockYouTubeApi } from './helpers/mock-youtube-api'
import { withDatabase } from './helpers/plain-secrets'
import { PublicAppServer } from './helpers/public-app'
import { startRtmpReceiver } from './helpers/rtmp-receiver'
import { openSealed } from './helpers/sealed-secrets'
import { spawnTracked } from './helpers/spawn-tracked'
import { SyncService } from './helpers/sync-service'
import { makeTempDir } from './helpers/temp-dir'
import { TEST_FFMPEG } from './helpers/test-ffmpeg'

const DEMO = fileURLToPath(new URL('../../../../.demo/', import.meta.url))
const IMG = join(DEMO, 'T-366-plan/img')
const SHOTS = join(DEMO, 'T-366/shots')
const REC = join(DEMO, 'T-366/rec')
const HUB = 'https://hub.radiocrestin.ro'
const STREAM_NAME = 'film-youtube-key'
const CHURCH = { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' }

/** The rig with the real way in: OBS (a second FFmpeg) → Church Hub's SRT ingest → YouTube and the HLS. */
class RelayRig extends HlsRig {
  receiver!: Awaited<ReturnType<typeof startRtmpReceiver>>
  push: ReturnType<typeof spawnTracked> | null = null

  override async start(env: Record<string, string> = {}): Promise<void> {
    await this.s3.start()
    this.receiver = await startRtmpReceiver(this.server.dataDir, STREAM_NAME)
    this.youtube = await startMockYouTubeApi({
      ingestion: {
        rtmpsIngestionAddress: this.receiver.ingestionAddress,
        streamName: STREAM_NAME,
      },
    })
    this.obs = await startMockObs({
      onStream: (active, target) =>
        void this.onObs(active, String(target.streamServiceSettings.server)),
    })
    await this.server.start({
      YOUTUBE_API_ORIGIN: this.youtube.origin,
      CHURCH_HUB_STREAMS_DIR: this.streamsDir,
      ...env,
    })
    this.api = await this.server.adminRequest()
    await connectYouTube(this.api, {
      accessToken: 'e2e-access',
      refreshToken: 'e2e-refresh',
      expiresAt: Date.now() + 24 * 3600 * 1000,
      channelName: 'Biserica Emanuel',
    })
    await this.api.put('/api/livestream/youtube/config', {
      data: {
        titleTemplate: 'Serviciu divin de Crăciun',
        descriptionChapters: false,
        streamKeyId: 'key-main',
      },
    })
    await this.api.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: this.obs.port, password: '' },
    })
    expect((await this.api.post('/api/livestream/obs/connect')).ok()).toBe(true)
  }

  private async onObs(active: boolean, url: string) {
    if (this.push) await killAndWait([this.push])
    this.push = active
      ? spawnTracked(
          TEST_FFMPEG,
          [
            ...encode('mountain-sunrise.jpg', ['-re'], 15),
            '-g',
            '30',
            '-keyint_min',
            '30',
            '-sc_threshold',
            '0',
            '-f',
            'mpegts',
            url,
          ],
          { stdio: 'ignore' },
        )
      : null
  }

  override async dispose(): Promise<void> {
    if (this.push) await killAndWait([this.push])
    await super.dispose()
    await this.receiver?.close()
  }
}
const google = new FakeGoogle()
const rig = new RelayRig()
const hubS3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

test.describe.configure({ mode: 'serial' })
test.setTimeout(1_500_000)
const expect = baseExpect.configure({ timeout: 60_000 })

const encode = (image: string, more: string[], fps: number) => [
  ...['-hide_banner', '-loglevel', 'error', '-y'],
  ...more,
  ...['-loop', '1', '-framerate', String(fps), '-i', join(IMG, image)],
  ...['-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100'],
  ...[
    '-vf',
    `scale=1600:900:force_original_aspect_ratio=increase,crop=1280:720:x='160+150*sin(t/9)':y='90+60*cos(t/11)'`,
  ],
  ...[
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '30',
    '-pix_fmt',
    'yuv420p',
  ],
  ...['-c:a', 'aac', '-b:a', '32k', '-ac', '1', '-shortest'],
]
const hls = (dir: string, seconds: number, fps: number, flags: string) => [
  ...['-g', String(seconds * fps), '-sc_threshold', '0', '-f', 'hls'],
  ...['-hls_time', String(seconds), '-hls_playlist_type', 'event'],
  ...['-hls_flags', `program_date_time+temp_file+independent_segments${flags}`],
  ...[
    '-hls_segment_filename',
    join(dir, 'segment_%05d.ts'),
    join(dir, 'index.m3u8'),
  ],
]

const PAST = [
  ['Serviciu divin de duminică dimineața', 'golden-wheat.jpg', 4, 78],
  ['Seară de rugăciune', 'starry-night.jpg', 8, 64],
  [
    'Concertul de Crăciun al corului și al fanfarei, împreună cu bisericile din Arad și Timișoara, ediția a XV-a',
    'sea-of-clouds.jpg',
    11,
    122,
  ],
  ['Botez', 'calm-ocean.jpg', 18, 95],
  ['Serviciu divin de duminică seara', 'misty-forest.jpg', 25, 71],
] as const

/** What the user would read: the hub's own address in place of this test's. */
async function showHubAddress(page: Page) {
  await page.addInitScript(
    ({ from, query, to }) => {
      const parse = JSON.parse
      const fix = (text: string) =>
        text.replaceAll(query, '').replaceAll(from, to)
      JSON.parse = (text: string, reviver) =>
        parse(typeof text === 'string' ? fix(text) : text, reviver)
      Response.prototype.json = async function () {
        return JSON.parse(await this.text())
      }
    },
    {
      from: publicApp.url,
      query: `?s=${encodeURIComponent(service.url)}`,
      to: HUB,
    },
  )
}

const VIEW = { width: 1440, height: 810 }
async function open(
  browser: Browser,
  options: Parameters<Browser['newContext']>[0] = {},
) {
  const context = await browser.newContext({
    viewport: VIEW,
    permissions: ['clipboard-read', 'clipboard-write'],
    ...options,
  })
  const page = await context.newPage()
  await page.addInitScript(() =>
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent =
        '[data-testid^="notification"],[data-testid*="toast-stack"]{display:none!important}'
      document.head.append(style)
    }),
  )
  return page
}
const film = { recordVideo: { dir: REC, size: { width: 1440, height: 810 } } }
async function filmed(page: Page, name: string) {
  const video = page.video()
  await page.context().close()
  if (video) renameSync(await video.path(), join(REC, `${name}.webm`))
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(SHOTS, `${name}.png`) })

test.beforeAll(async () => {
  test.setTimeout(400_000)
  mkdirSync(SHOTS, { recursive: true })
  await hubS3.start()
  await google.start()
  google.account = { sub: 'film-owner', email: 'owner@example.com' }
  await service.start(hubS3.endpoint, {
    ALLOWED_ORIGINS: publicApp.url,
    ...google.serviceEnv,
  })
  await publicApp.start()
  await rig.start({
    CHURCH_HUB_SYNC_URL: service.url,
    CHURCH_HUB_BACKEND_URL: service.url,
    CHURCH_HUB_SIGNALING_URL: service.url,
    CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
  })
})
test.afterAll(async () => {
  test.setTimeout(120_000)
  await rig.dispose()
  await publicApp.stop()
  await service.dispose()
  await google.stop()
  await hubS3.stop()
})

test('film', async ({ browser }) => {
  const appState = {
    baseURL: rig.server.baseURL,
    storageState: await rig.api.storageState(),
  }
  await rig.api
    .put('/api/settings/app_settings/language', { data: { value: 'en' } })
    .catch(() => {})
  await rig.api.post('/api/settings/app_settings', {
    data: { key: 'language', value: 'en' },
  })
  // 1. No cloud, then no storage: asks for some.
  const setup = await open(browser, appState)
  await setup.goto('/livestream')
  await expect(setup.getByTestId('videos-cloud-off')).toBeVisible({
    timeout: 60_000,
  })
  await shot(setup, 'app-cloud-off')
  await setup.context().close()
  const signIn = await rig.api.post('/api/sync/cloud/owner/sign-in', {
    data: { intent: 'connect', profile: CHURCH },
  })
  expect(signIn.ok(), await signIn.text()).toBe(true)
  await followSignIn((await signIn.json()).data.authUrl)
  await expect
    .poll(
      async () =>
        (await (await rig.api.get('/api/sync/status')).json()).data.cloud
          ?.profile?.name,
    )
    .toBe(CHURCH.name)
  // OBS → Church Hub, as Settings › Livestream › Stream source sets it.
  const sourced = await rig.api.put('/api/livestream/source/config', {
    data: { source: 'obs-relay', ingestPort: await freePort() },
  })
  expect(sourced.ok(), await sourced.text()).toBe(true)
  const pointed = await rig.api.post(
    '/api/livestream/source/obs/use-church-hub',
  )
  expect(pointed.ok(), await pointed.text()).toBe(true)
  // The church's name, as its owner gave it.
  const request = await open(browser, { ...appState, ...film })
  await request.goto('/livestream')
  await expect(request.getByTestId('watch-request-storage')).toBeVisible({
    timeout: 60_000,
  })
  await request.waitForTimeout(1500)
  await request.getByTestId('watch-request-storage').hover()
  await request.waitForTimeout(700)
  await request.getByTestId('watch-request-storage').click()
  await request.getByTestId('storage-request-contact').fill('')
  await request
    .getByTestId('storage-request-contact')
    .pressSequentially('ana@biserica.example', { delay: 40 })
  await request
    .getByTestId('storage-request-note')
    .pressSequentially('Two services every Sunday.', { delay: 30 })
  await shot(request, 'app-storage-dialog')
  await request.waitForTimeout(600)
  await request.getByTestId('storage-request-send').click()
  await expect(request.getByTestId('storage-request-sent')).toBeVisible()
  await request.waitForTimeout(2500)
  await shot(request, 'app-storage-sent')
  await filmed(request, 'storage')
  // The same page in light, on a phone, and with the hub slow to answer.
  for (const [name, theme, viewport] of [
    ['light', 'light', VIEW],
    ['phone', 'dark', { width: 390, height: 844 }],
  ] as const) {
    await rig.api.post('/api/settings/app_settings', {
      data: { key: 'theme', value: theme },
    })
    const page = await open(browser, { ...appState, viewport })
    let answer = () => {}
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route('**/api/church-videos', async (route) => {
      await answered
      await route.fallback()
    })
    await page.goto('/livestream')
    await expect(page.getByTestId('livestream-scenes')).toBeVisible()
    await page.waitForTimeout(500)
    await shot(page, `idle-${name}-waiting`)
    answer()
    await expect(page.getByTestId('watch-page-card')).toBeVisible()
    await page.waitForTimeout(500)
    await page.getByTestId('watch-page-card').scrollIntoViewIfNeeded()
    await shot(page, `idle-${name}`)
    await page.context().close()
  }
})
