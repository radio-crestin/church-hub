import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { type FakeObsPush, startFakeObsPush } from './helpers/fake-obs-push'
import { freePort } from './helpers/free-port'
import {
  type MockObs,
  OBS_YOUTUBE_SERVICE,
  type StreamService,
  startMockObs,
} from './helpers/mock-obs-websocket'
import {
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'
import { type RtmpReceiver, startRtmpReceiver } from './helpers/rtmp-receiver'
import {
  startWebhookReceiver,
  type WebhookReceiver,
} from './helpers/webhook-receiver'

/**
 * The "OBS → Church Hub" source: after the user agrees, Church Hub sets OBS
 * to stream to its SRT ingest, the key as passphrase (keeping OBS's own
 * settings to give back), starts OBS, and its FFmpeg copies OBS's stream to
 * YouTube (a local RTMP receiver) and the local HLS. OBS dropping and coming
 * back goes on in the same HLS; a caller without the key gets nothing in.
 * OBS and YouTube are local stand-ins; a second FFmpeg plays OBS. A webhook
 * shows the live events carry OBS's scene.
 */

const STREAM_NAME = 'e2e-relay-youtube-key'

/** The key in an ingest URL (its SRT passphrase). */
const passphraseOf = (url: string) =>
  new URL(url).searchParams.get('passphrase') ?? ''

/** A caller to the ingest at `port` with `passphrase` (none: no encryption). */
const callerUrl = (port: number, passphrase?: string) =>
  `srt://127.0.0.1:${port}?mode=caller${passphrase ? `&passphrase=${passphrase}&pbkeylen=32` : ''}`

let youtube: MockYouTubeApi
let receiver: RtmpReceiver
let obs: MockObs
let push: FakeObsPush | null = null
let server: ExtraServer
let api: APIRequestContext
let ingestPort: number
let webhooks: WebhookReceiver

test.describe.configure({ mode: 'serial' })
test.setTimeout(240_000)

const streamsDir = () => join(server.dataDir, 'streams')

const streamFolders = () =>
  existsSync(streamsDir()) ? readdirSync(streamsDir()).sort() : []

/** The playlist of the stream in `folder` (the first one by default). */
function playlist(folder = streamFolders()[0]): string {
  const file = folder ? join(streamsDir(), folder, 'hls', 'index.m3u8') : ''
  return file && existsSync(file) ? readFileSync(file, 'utf8') : ''
}

const segments = (folder?: string) =>
  playlist(folder).match(/segment_\d{5}\.ts/g) ?? []

/** The live events the webhook got, by name. */
const delivered = (name: string) =>
  webhooks.received
    .map((hook) => JSON.parse(hook.body))
    .filter((event) => event.event === name)

/** OBS streams where it is set to, as OBS does on StartStream. */
async function onObsStream(active: boolean, service: StreamService) {
  await push?.stop()
  push = null
  if (!active) return
  push = startFakeObsPush(String(service.streamServiceSettings.server))
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  server = new ExtraServer()
  ingestPort = await freePort()
  receiver = await startRtmpReceiver(server.dataDir, STREAM_NAME)
  youtube = await startMockYouTubeApi({
    ingestion: {
      rtmpsIngestionAddress: receiver.ingestionAddress,
      streamName: STREAM_NAME,
    },
  })
  obs = await startMockObs({
    onStream: (active, service) => void onObsStream(active, service),
  })
  await server.start({
    YOUTUBE_API_ORIGIN: youtube.origin,
    CHURCH_HUB_STREAMS_DIR: streamsDir(),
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
  await api.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port: obs.port, password: '' },
  })
  const connected = await api.post('/api/livestream/obs/connect')
  expect(connected.ok(), await connected.text()).toBe(true)
  webhooks = await startWebhookReceiver()
  const hook = await api.post('/api/webhooks', {
    data: {
      name: 'Live events',
      url: webhooks.url,
      secret: 'e2e-webhook-secret',
      events: ['stream.started', 'obs.scene_changed'],
    },
  })
  expect(hook.status(), await hook.text()).toBe(201)
})

test.afterAll(async () => {
  await push?.stop()
  await api?.dispose()
  await server?.dispose()
  await obs?.close()
  await receiver?.close()
  await youtube?.close()
  await webhooks?.close()
})

test('OBS is set up with consent, relayed to YouTube and the HLS, and restored', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()

  await page.goto('/settings/livestream/source')
  await page.getByTestId('stream-source-obs-relay').click()
  const relay = page.getByTestId('stream-source-relay-settings')
  await expect(relay).toBeVisible()
  const port = page.getByTestId('ingest-port')
  await port.fill(String(ingestPort))
  await port.blur()
  const local = page.getByTestId('ingest-server-local').locator('code')
  await expect(local).toContainText(`srt://127.0.0.1:${ingestPort}?mode=caller`)
  const ingestUrl = (await local.textContent()) ?? ''
  const key = passphraseOf(ingestUrl)
  expect(key).toMatch(/^[\w-]{16,}$/)
  expect(ingestUrl).toContain('pbkeylen=32')

  // Nothing changes in OBS until the user agrees.
  const setup = page.getByTestId('obs-relay-setup')
  await expect(setup).toHaveAttribute('data-state', 'elsewhere')
  await setup
    .getByRole('button', { name: /Set up OBS|Configurează OBS/ })
    .click()
  const dialog = page.getByTestId('set-up-obs-dialog')
  await expect(dialog).toBeVisible()
  expect(obs.streamService()).toEqual(OBS_YOUTUBE_SERVICE)
  await dialog
    .getByRole('button', { name: /Change OBS's settings|Schimbă setările OBS/ })
    .click()
  await expect(setup).toHaveAttribute('data-state', 'usesChurchHub')
  expect(obs.streamService()).toEqual({
    streamServiceType: 'rtmp_custom',
    streamServiceSettings: { server: ingestUrl, key: '', use_auth: false },
  })

  // Start: Church Hub listens, then starts OBS, which streams to it.
  await page.goto('/livestream')
  await page
    .getByRole('button', { name: /^(Start Stream|Pornește live-ul)/ })
    .click()
  const status = page.getByTestId('stream-source-status')
  await expect(status).toHaveAttribute('data-receiving', 'true', {
    timeout: 60_000,
  })
  await expect(status).toHaveAttribute('data-youtube', 'true')
  await expect
    .poll(() => segments().length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(2)
  expect(playlist()).toMatch(/#EXT-X-PROGRAM-DATE-TIME:/)
  await expect
    .poll(() => receiver.received(), { timeout: 30_000 })
    .toBeGreaterThan(100_000)
  const engine = (await (await api.get('/api/livestream/source/status')).json())
    .data
  expect(engine).toMatchObject({ source: 'obs-relay', encoder: 'copy' })

  // Live events carry OBS's scene, as the connected OBS reports it.
  await expect
    .poll(() => delivered('stream.started').length, { timeout: 20_000 })
    .toBe(1)
  // The scene Church Hub switched OBS to as the stream started.
  expect(delivered('stream.started')[0].screen.obsScene).toBe('Început')
  obs.selectScene('Predica')
  await expect
    .poll(() => delivered('obs.scene_changed').at(-1)?.screen.obsScene, {
      timeout: 20_000,
    })
    .toBe('Predica')

  // OBS drops and comes back: the same playlist goes on.
  const before = segments().length
  await push?.stop()
  await expect(status).toHaveAttribute('data-receiving', 'false', {
    timeout: 20_000,
  })
  push = startFakeObsPush(ingestUrl)
  await expect
    .poll(() => segments().length, { timeout: 60_000 })
    .toBeGreaterThan(before + 1)
  expect(playlist()).toContain('#EXT-X-DISCONTINUITY')
  expect(playlist()).not.toContain('#EXT-X-ENDLIST')
  expect(new Set(segments()).size).toBe(segments().length)

  // Stop: OBS stops, the playlist ends.
  await page
    .getByRole('button', { name: /^(Stop Stream|Oprește live-ul)/ })
    .click()
  await expect(status).toHaveCount(0, { timeout: 30_000 })
  await expect.poll(playlist).toMatch(/#EXT-X-ENDLIST\n$/)
  await expect.poll(() => push).toBeNull()

  // A wrong port is refused here, in words; a new port or key reaches the
  // OBS set up to stream here, which keeps its own settings to give back.
  await page.goto('/settings/livestream/source')
  await port.fill('99')
  await port.blur()
  await expect(relay.getByRole('alert')).toHaveText(/1024.+65535/)
  await expect(port).toHaveValue(String(ingestPort))
  const newPort = await freePort()
  await port.fill(String(newPort))
  await port.blur()
  const obsServer = () =>
    String(obs.streamService().streamServiceSettings.server)
  await expect.poll(obsServer).toContain(`srt://127.0.0.1:${newPort}?`)
  await relay.getByRole('button', { name: /^(New key|Cheie nouă)$/ }).click()
  await page
    .getByRole('button', { name: /^(Create a new key|Creează o cheie nouă)$/ })
    .click()
  await expect(local).not.toContainText(key)
  const newKey = passphraseOf((await local.textContent()) ?? '')
  await expect.poll(() => passphraseOf(obsServer())).toBe(newKey)
  await expect(setup).toHaveAttribute('data-state', 'usesChurchHub')

  // Back to OBS → YouTube: OBS's own settings come back, once agreed to,
  // then or later.
  await page.getByTestId('stream-source-obs-direct').click()
  const offered = page.getByTestId('restore-obs-on-switch-dialog')
  await expect(offered).toBeVisible()
  await offered.getByRole('button', { name: /^(Cancel|Anulează)$/ }).click()
  const still = page.getByTestId('obs-still-on-church-hub')
  await expect(still).toBeVisible()
  await still
    .getByRole('button', { name: /^(Restore OBS|Pune la loc setările OBS)$/ })
    .click()
  await page
    .getByTestId('restore-obs-dialog')
    .getByRole('button', { name: /Put them back|Pune-le la loc/ })
    .click()
  await expect.poll(() => obs.streamService()).toEqual(OBS_YOUTUBE_SERVICE)
  await expect(still).toHaveCount(0)
  await context.close()

  // The keys never show in the server's logs.
  for (const secret of [STREAM_NAME, key, newKey, 'obs-own-youtube-key']) {
    expect(server.log).not.toContain(secret)
  }
})

test('a caller without the key gets nothing into YouTube or the HLS', async () => {
  await api.put('/api/livestream/source/config', {
    data: { source: 'obs-relay', ingestPort },
  })
  await api.post('/api/livestream/obs/disconnect')
  const key = passphraseOf(
    (await (await api.get('/api/livestream/source/config')).json()).data.ingest
      .local,
  )
  const earlier = new Set(streamFolders())
  const received = receiver.received()
  const started = await api.post('/api/livestream/obs/stream/start')
  expect(started.ok(), await started.text()).toBe(true)
  const folder = streamFolders().find((f) => !earlier.has(f)) as string
  expect(folder).toBeTruthy()

  // A wrong passphrase and none at all: refused in SRT's handshake.
  for (const passphrase of ['not-the-ingest-key', undefined]) {
    const intruder = startFakeObsPush(callerUrl(ingestPort, passphrase))
    await new Promise((resolve) => setTimeout(resolve, 6000))
    await intruder.stop()
  }
  expect(segments(folder)).toEqual([])
  expect(receiver.received()).toBe(received)
  const engine = (await (await api.get('/api/livestream/source/status')).json())
    .data
  expect(engine).toMatchObject({ running: true, receiving: false })

  // The ingest still listens: the key gets in.
  const owner = startFakeObsPush(callerUrl(ingestPort, key))
  await expect
    .poll(() => segments(folder).length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(1)
  await owner.stop()

  const stopped = await api.post('/api/livestream/obs/stream/stop')
  expect(stopped.ok(), await stopped.text()).toBe(true)
  expect(server.log).not.toContain(key)
})
