import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { type FakeObsPush, startFakeObsPush } from './helpers/fake-obs-push'
import { freePort } from './helpers/free-port'
import {
  type MockObs,
  OBS_YOUTUBE_SERVICE,
  startMockObs,
} from './helpers/mock-obs-websocket'
import { TEST_FFMPEG } from './helpers/test-ffmpeg'

/**
 * "OBS → Church Hub" when OBS's stream does not come in: the Live Stream page
 * says why and what to do, and an OBS that keeps trying can still be started,
 * stopped and given its own settings back. YouTube is not set up, so the
 * stream goes to the HLS only.
 */

const START = /^(Start livestream|Pornește transmisiunea)/

let server: ExtraServer
let api: APIRequestContext
let obs: MockObs
let page: Page
let push: FakeObsPush | null = null
let ingestPort: number

test.describe.configure({ mode: 'serial' })
test.setTimeout(120_000)

const problem = () => page.getByTestId('stream-problem')
/** OBS's stream comes in. */
const receives = () =>
  expect
    .poll(
      async () =>
        (await (await api.get('/api/livestream/source/status')).json()).data
          .receiving,
      { timeout: 60_000 },
    )
    .toBe(true)

const ok = async (
  method: 'get' | 'post' | 'put',
  path: string,
  data?: object,
) => {
  const response = await api[method](`/api/livestream${path}`, { data })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

const stopPush = async () => {
  await push?.stop()
  push = null
}

/** OBS streams where it is set to; `key` instead of its own, as an old one. */
async function pushFromObs(key?: string) {
  await stopPush()
  const url = new URL(String(obs.streamService().streamServiceSettings.server))
  if (key) url.searchParams.set('passphrase', key)
  push = startFakeObsPush(url.href)
}

test.beforeAll(async ({ browser }) => {
  server = new ExtraServer()
  ingestPort = await freePort()
  obs = await startMockObs({
    onStream: (active) => void (active ? pushFromObs() : stopPush()),
  })
  await server.start({
    CHURCH_HUB_STREAMS_DIR: join(server.dataDir, 'streams'),
  })
  api = await server.adminRequest()
  await ok('put', '/obs/config', {
    host: '127.0.0.1',
    port: obs.port,
    password: '',
  })
  await ok('post', '/obs/connect')
  await ok('put', '/source/config', { source: 'obs-relay', ingestPort })
  await ok('post', '/source/obs/use-church-hub')
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
  await page.goto('/livestream')
})

test.afterAll(async () => {
  await stopPush()
  await page?.context().close()
  await api?.dispose()
  await server?.dispose()
  await obs?.close()
})

test('the bundled FFmpeg does not cut off an OBS whose SRT is older than 1.5.4', () => {
  // The libsrt that sends a second key, and ends the connection when the other
  // side does not confirm it within 3 s, which no libsrt before 1.5.4 does:
  // OBS 32 still has 1.5.2. Its error message tells it apart.
  expect(
    readFileSync(TEST_FFMPEG).includes(
      'peer did not acknowledge the independent TX key',
    ),
  ).toBe(false)
})

test('OBS started before the livestream: the page says so, and Start brings OBS in', async () => {
  await expect(page.getByRole('button', { name: START })).toBeVisible()
  await expect(problem()).toHaveCount(0)
  obs.failToConnect()
  await expect(problem()).toHaveAttribute('data-reason', 'not-started')

  // OBS was connected before, and keeps trying: it is started anew.
  obs.loseConnection()
  await page.getByRole('button', { name: START }).click()
  await receives()
  await expect(problem()).toHaveCount(0)
})

test('an OBS whose connection keeps breaking: the page says so', async () => {
  for (let restarts = 1; restarts <= 3; restarts++) {
    await stopPush()
    await expect
      .poll(async () => (await ok('get', '/source/status')).restarts, {
        timeout: 30_000,
      })
      .toBe(restarts)
    if (restarts === 3) break
    expect((await ok('get', '/source/status')).problem).toBeNull()
    await pushFromObs()
    await expect
      .poll(async () => (await ok('get', '/source/status')).receiving, {
        timeout: 30_000,
      })
      .toBe(true)
  }
  await expect(problem()).toHaveAttribute('data-reason', 'keeps-dropping')
})

test('Stop ends an OBS that is trying to connect again', async () => {
  obs.loseConnection()
  await ok('post', '/obs/stream/stop')
  expect(obs.isStreaming()).toBe(false)
  await expect(problem()).toHaveCount(0)
})

test('an OBS with an old key is turned away: the page says so until it has the right one', async () => {
  await ok('post', '/obs/disconnect')
  await ok('post', '/obs/stream/start')
  await pushFromObs('a-key-from-before')
  await expect(problem()).toHaveAttribute('data-reason', 'wrong-key', {
    timeout: 30_000,
  })
  await pushFromObs()
  await receives()
  await expect(problem()).toHaveCount(0)
  await ok('post', '/obs/stream/stop')
})

test('back to OBS → YouTube while OBS still tries Church Hub: its own settings come back at once', async () => {
  await ok('post', '/obs/connect')
  await ok('put', '/source/config', { source: 'obs-direct' })
  obs.loseConnection()
  await expect(problem()).toHaveAttribute(
    'data-reason',
    'still-on-church-hub',
    { timeout: 30_000 },
  )
  await ok('post', '/source/obs/restore')
  expect(obs.streamService()).toEqual(OBS_YOUTUBE_SERVICE)
  expect(obs.isStreaming()).toBe(false)
  expect((await ok('get', '/source/status')).problem).toBeNull()
})
