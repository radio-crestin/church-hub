import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import {
  CREATED_BROADCAST_ID,
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'
import { openSocket } from './helpers/open-socket'

/**
 * T-419: the Live Stream page says how the video does on YouTube, by
 * YouTube's own word: its link shows from the start, but it is called live,
 * and the link ready, only once YouTube says viewers can watch it. The section
 * is always there: without a link it shows that one is waited for. YouTube and
 * OBS are local stand-ins.
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

let youtube: MockYouTubeApi
let obs: MockObs
let server: ExtraServer
let api: APIRequestContext
let page: Page
/** Where the server takes a request for one from another computer. */
let lanURL: string

const status = () => page.getByTestId('youtube-video-status')
const link = () => page.getByTestId('broadcast-link')
const notReady = () => page.getByTestId('broadcast-link-not-ready')
const open = () =>
  page.getByRole('button', { name: /^(Open on YouTube|Deschide pe YouTube)$/ })
const button = () => page.getByTestId('stream-button')
const waitsForLink = () =>
  page.getByTestId('youtube-row').getByTestId('link-loading')

/** No livestream: the section stays, with no link and nothing to open. */
async function showsNoVideo() {
  await expect(status()).toHaveAttribute('data-state', 'idle')
  await expect(waitsForLink()).toBeVisible()
  await expect(link()).toHaveCount(0)
  await expect(open()).toBeDisabled()
}

/** YouTube says `video`; the page shows `state`, and the link ready or not. */
async function shows(
  video: MockYouTubeApi['video'],
  state: string,
  { ready }: { ready: boolean },
) {
  youtube.video = video
  await expect(status()).toHaveAttribute('data-state', state)
  await expect(link()).toContainText(`https://youtu.be/${CREATED_BROADCAST_ID}`)
  await expect(open()).toBeEnabled()
  await expect(waitsForLink()).toHaveCount(0)
  await expect(notReady()).toHaveCount(ready ? 0 : 1)
  // The button says "Live" only while YouTube does.
  const label = button().getByText('Live', { exact: true })
  await expect(label).toHaveCount(state === 'live' ? 1 : 0)
  await expect(button()).toHaveAttribute('data-state', 'live')
}

/** YouTube is asked nothing more about the livestream's video. */
async function isAskedNoMore() {
  const asked = () =>
    youtube.requests.filter(
      ({ method, path, query }) =>
        method === 'GET' &&
        path === '/youtube/v3/liveBroadcasts' &&
        query.get('id') === CREATED_BROADCAST_ID,
    ).length
  // One read may still be under way.
  await page.waitForTimeout(400)
  const before = asked()
  await page.waitForTimeout(1_500)
  expect(asked()).toBe(before)
}

test.beforeAll(async ({ browser }) => {
  youtube = await startMockYouTubeApi()
  obs = await startMockObs()
  server = new ExtraServer()
  const lanPort = await freePort()
  lanURL = `http://127.0.0.1:${lanPort}`
  await server.start({
    CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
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

test('the page follows the video from its start on YouTube', async () => {
  youtube.video = { lifeCycleStatus: 'ready', streamStatus: 'ready' }
  await page.goto('/livestream')
  await showsNoVideo()
  await button().click()
  // The link is there, beside the countdown, before the video starts.
  await expect(page.getByTestId('stream-start-countdown')).toBeVisible()
  await expect(link()).toContainText(`https://youtu.be/${CREATED_BROADCAST_ID}`)
  await expect(notReady()).toBeVisible()
  await expect(button()).toHaveAttribute('data-state', 'starting')
  await expect(button()).toHaveAttribute('data-state', 'live', {
    timeout: 30_000,
  })

  const arriving = { streamStatus: 'active' }
  await shows(youtube.video, 'waiting', { ready: false })
  await shows({ lifeCycleStatus: 'liveStarting', ...arriving }, 'waiting', {
    ready: false,
  })
  await shows(
    { lifeCycleStatus: 'ready', ...arriving, enableAutoStart: false },
    'needs-go-live',
    { ready: false },
  )
  // YouTube can't be asked before it ever said viewers can watch.
  await shows('down', 'unknown', { ready: false })
  await shows({ lifeCycleStatus: 'live', ...arriving }, 'live', {
    ready: true,
  })

  // The internet drops, then comes back; YouTube stops answering.
  await shows(
    { lifeCycleStatus: 'live', streamStatus: 'inactive' },
    'no-signal',
    {
      ready: true,
    },
  )
  await shows({ lifeCycleStatus: 'live', ...arriving }, 'live', {
    ready: true,
  })
  await shows('down', 'unknown', { ready: true })
})

test('a page opened mid-stream hears the state too', async () => {
  const live = { lifeCycleStatus: 'live', streamStatus: 'active' }
  await shows(live, 'live', { ready: true })
  await page.reload()
  await shows(live, 'live', { ready: true })
})

test('once stopped, the page is clear and YouTube is asked no more', async () => {
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'idle')
  await showsNoVideo()
  await isAskedNoMore()
})

test('a video YouTube ended says so, and YouTube is asked no more', async () => {
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'live', {
    timeout: 30_000,
  })
  await shows({ lifeCycleStatus: 'live', streamStatus: 'active' }, 'live', {
    ready: true,
  })
  await shows(
    { lifeCycleStatus: 'complete', streamStatus: 'active' },
    'ended',
    { ready: true },
  )
  await isAskedNoMore()
})

test('only who may follow the livestream is told of its video', async () => {
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'idle')
  await expect(button()).toBeEnabled()

  const tokenOf = async (permission: string) => {
    const made = await api.post('/api/users', {
      data: { name: `E2E ${permission}`, permissions: [permission] },
    })
    expect(made.ok(), await made.text()).toBe(true)
    return (await made.json()).data.token as string
  }
  const songs = await tokenOf('songs.view')
  const followers = await Promise.all(
    ['livestream.use', 'control_room.control'].map(tokenOf),
  )
  const openAll = async () => ({
    told: await Promise.all(followers.map((t) => openSocket(lanURL, t))),
    // An account for the songs, and another computer with no account.
    untold: [await openSocket(lanURL, songs), await openSocket(lanURL)],
  })
  type Socket = Awaited<ReturnType<typeof openSocket>>
  const hears = (sockets: Socket[], state: string) =>
    expect
      .poll(() =>
        sockets.map(
          ({ messages }) =>
            messages.findLast(({ type }) => type === 'youtube_video_status')
              ?.payload?.state,
        ),
      )
      .toEqual(sockets.map(() => state))

  youtube.video = { lifeCycleStatus: 'live', streamStatus: 'active' }
  const before = await openAll()
  await button().click()
  await hears(before.told, 'live')
  const during = await openAll()
  await hears(during.told, 'live')
  // By a second state, the first has reached everyone it was sent to.
  youtube.video = { lifeCycleStatus: 'live', streamStatus: 'inactive' }
  await hears([...before.told, ...during.told], 'no-signal')
  await expect(button()).toHaveAttribute('data-state', 'live')
  await button().click()
  await expect(button()).toHaveAttribute('data-state', 'idle')
  const after = await openAll()
  await hears(after.told, 'no-signal')

  // The id alone opens an unlisted video: no message at all may carry it.
  const telling = ({ messages }: Socket) =>
    messages
      .filter((m) => JSON.stringify(m).includes(CREATED_BROADCAST_ID))
      .map(({ type }) => type)
  const all = [before, during, after]
  for (const socket of all.flatMap(({ told }) => told))
    expect(telling(socket)).toContain('youtube_video_status')
  expect(all.flatMap(({ untold }) => untold.flatMap(telling))).toEqual([])
  for (const { told, untold } of all)
    for (const socket of [...told, ...untold]) socket.close()
})
