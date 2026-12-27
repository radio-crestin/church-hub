import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import {
  CREATED_BROADCAST_ID,
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'

/**
 * T-419: the Live Stream page says how the video does on YouTube, by
 * YouTube's own word: it is called live, and its link shown, only once
 * YouTube says viewers can watch it. YouTube and OBS are local stand-ins.
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

let youtube: MockYouTubeApi
let obs: MockObs
let server: ExtraServer
let api: APIRequestContext
let page: Page

const status = () => page.getByTestId('youtube-video-status')
const link = () => page.getByTestId('broadcast-link')
const watch = () =>
  page.getByRole('button', { name: /^(Watch live|Urmărește live)$/ })
const button = () => page.getByTestId('stream-button')

/** YouTube says `video`; the page shows `state`, with the link or without. */
async function shows(
  video: MockYouTubeApi['video'],
  state: string,
  { linked }: { linked: boolean },
) {
  youtube.video = video
  await expect(status()).toHaveAttribute('data-state', state)
  await expect(link()).toHaveCount(linked ? 1 : 0)
  await expect(watch()).toHaveCount(linked ? 1 : 0)
  // The button says "Live" only while YouTube does.
  const label = button().getByText('Live', { exact: true })
  await expect(label).toHaveCount(state === 'live' ? 1 : 0)
  await expect(button()).toHaveAttribute('data-state', 'live')
}

test.beforeAll(async ({ browser }) => {
  youtube = await startMockYouTubeApi()
  obs = await startMockObs()
  server = new ExtraServer()
  await server.start({
    YOUTUBE_API_ORIGIN: youtube.origin,
    CHURCH_HUB_YOUTUBE_STATE_MS: '300',
  })
  api = await server.adminRequest()
  await server.skipOnboarding(api)
  const tokens = await connectYouTube(api, {
    accessToken: 'e2e-access',
    refreshToken: 'e2e-refresh',
    expiresAt: Date.now() + 24 * 3600 * 1000,
    channelName: 'Biserica Exemplu',
  })
  expect(tokens.ok()).toBe(true)
  await api.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port: obs.port, password: '' },
  })
  const connected = await api.post('/api/livestream/obs/connect')
  expect(connected.ok()).toBe(true)
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
})

test.afterAll(async () => {
  await page?.context().close()
  await api?.dispose()
  await server?.dispose()
  await obs?.close()
  await youtube?.close()
})

test('the page follows the video from its start on YouTube to its end', async () => {
  youtube.video = { lifeCycleStatus: 'ready', streamStatus: 'ready' }
  await page.goto('/livestream')
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'live', {
    timeout: 30_000,
  })

  const arriving = { streamStatus: 'active' }
  await shows(youtube.video, 'waiting', { linked: false })
  await shows({ lifeCycleStatus: 'liveStarting', ...arriving }, 'waiting', {
    linked: false,
  })
  await shows(
    { lifeCycleStatus: 'ready', ...arriving, enableAutoStart: false },
    'needs-go-live',
    { linked: false },
  )
  await shows({ lifeCycleStatus: 'live', ...arriving }, 'live', {
    linked: true,
  })
  await expect(link()).toContainText(`https://youtu.be/${CREATED_BROADCAST_ID}`)

  // The internet drops, then comes back; YouTube stops answering.
  await shows(
    { lifeCycleStatus: 'live', streamStatus: 'inactive' },
    'no-signal',
    {
      linked: true,
    },
  )
  await shows({ lifeCycleStatus: 'live', ...arriving }, 'live', {
    linked: true,
  })
  await shows('down', 'unknown', { linked: true })
  await shows({ lifeCycleStatus: 'complete', ...arriving }, 'ended', {
    linked: true,
  })
})

test('a page opened mid-stream hears the state too', async () => {
  youtube.video = { lifeCycleStatus: 'ready', streamStatus: 'active' }
  await expect(status()).toHaveAttribute('data-state', 'waiting')
  await page.reload()
  await shows(youtube.video, 'waiting', { linked: false })
})

test('once stopped, the page is clear and YouTube is asked no more', async () => {
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'idle')
  await expect(status()).toHaveCount(0)
  await expect(link()).toHaveCount(0)
  const asked = () =>
    youtube.requests.filter(
      ({ method, path, query }) =>
        method === 'GET' &&
        path === '/youtube/v3/liveBroadcasts' &&
        query.get('id') === CREATED_BROADCAST_ID,
    ).length
  // One read may still be under way as the stream stops.
  await page.waitForTimeout(400)
  const before = asked()
  await page.waitForTimeout(1_500)
  expect(asked()).toBe(before)
})
