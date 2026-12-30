import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { encryptedAddressOf } from './helpers/lan-address'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import {
  CREATED_BROADCAST_ID,
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'
import { openSocket } from './helpers/open-socket'
import { rawRequest } from './helpers/raw-request'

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
/** Where the server takes a request for one from another computer, encrypted. */
let lanURL: string

const status = () => page.getByTestId('youtube-video-status')
const link = () => page.getByTestId('share-message')
const copy = () => page.getByTestId('share-message-copy')
const notReady = () => page.getByTestId('broadcast-link-not-ready')
const open = () =>
  page.getByRole('button', { name: /^(Open on YouTube|Deschide pe YouTube)$/ })
const button = () => page.getByTestId('stream-button')
const waitsForLink = () =>
  page.getByTestId('youtube-player').getByTestId('link-loading')

/** No livestream: the section stays, with no link and nothing to open. */
async function showsNoVideo() {
  await expect(status()).toHaveAttribute('data-state', 'idle')
  await expect(waitsForLink()).toBeVisible()
  // The church's message is there already, all of it but the link.
  await expect(link()).toContainText(/\d\d\.\d\d\.\d{4}/)
  await expect(link()).not.toContainText('http')
  await expect(copy()).toBeDisabled()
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
  await server.start({
    CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
    YOUTUBE_API_ORIGIN: youtube.origin,
    CHURCH_HUB_YOUTUBE_STATE_MS: '300',
  })
  lanURL = await encryptedAddressOf(`http://127.0.0.1:${lanPort}`)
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

test('the message is the church’s own text, filled in, and only settings editors change it', async () => {
  const youTubeLink = `https://youtu.be/${CREATED_BROADCAST_ID}`
  const messageFor = async (url: string) =>
    (
      await (
        await api.get(
          `/api/livestream/message?broadcastUrl=${encodeURIComponent(url)}`,
        )
      ).json()
    ).data.message as string
  const byDefault = await messageFor(youTubeLink)
  expect(byDefault).toMatch(/^\S+.* \d\d\.\d\d\.\d{4}\nhttps:/)

  await page.getByTestId('share-message-edit').click()
  const text = page.getByTestId('edit-message-text')
  await expect(text).toHaveValue('{day} {date}\n{link}')
  await text.fill('Pace! Ne vedem la ')
  await page.getByTestId('edit-message-link').click()
  await text.press('End')
  await text.pressSequentially(' ($& {altceva})')
  // One the server didn't save stays there, and says so.
  const route = '**/api/livestream/message/template'
  await page.route(route, (request) =>
    request.fulfill({ status: 500, json: { error: 'disk full' } }),
  )
  const dialog = page.getByTestId('edit-message-dialog')
  await page.getByTestId('edit-message-save').click()
  await expect(dialog.getByRole('alert')).toContainText('disk full')
  await expect(text).toHaveValue('Pace! Ne vedem la {link} ($& {altceva})')
  await page.unroute(route)
  const elsewhere = await page.context().newPage()
  await elsewhere.goto('/livestream')
  const shownElsewhere = elsewhere.getByTestId('share-message')
  await expect(shownElsewhere).toContainText(/\d\d\.\d\d\.\d{4}/)
  await page.getByTestId('edit-message-save').click()
  await expect(dialog).toHaveCount(0)
  // Every page that is open has it at once.
  await expect(shownElsewhere).toContainText('Pace! Ne vedem la')
  await elsewhere.close()
  // What isn't a place stays as it was written.
  await expect(link()).toHaveText(/^Pace! Ne vedem la .+ \(\$& \{altceva\}\)$/)
  expect(await messageFor(youTubeLink)).toBe(
    `Pace! Ne vedem la ${youTubeLink} ($& {altceva})`,
  )

  const template = '/api/livestream/message/template'
  const put = (data: object, headers = {}) =>
    api.put(template, { data, headers })
  // A text that forgot the link still shares it.
  expect((await put({ template: 'Suntem live!' })).ok()).toBe(true)
  expect(await messageFor(youTubeLink)).toBe(`Suntem live!\n${youTubeLink}`)
  expect((await put({ template: 5 })).status()).toBe(400)
  expect((await put({ template: 'a'.repeat(2001) })).status()).toBe(400)

  // Who only runs the livestream reads the message and can't change it.
  const made = await api.post('/api/users', {
    data: { name: 'E2E operator', permissions: ['livestream.use'] },
  })
  const { token } = (await made.json()).data
  const asOperator = (method: string) =>
    rawRequest(lanURL, template, {
      method,
      headers: {
        'X-User-Auth': token,
        'Content-Type': 'application/json',
      },
      body: method === 'PUT' ? '{"template":"x"}' : undefined,
    }).then(({ status }) => status)
  expect(await asOperator('GET')).toBe(200)
  expect(await asOperator('PUT')).toBe(403)
  expect(await messageFor(youTubeLink)).toBe(`Suntem live!\n${youTubeLink}`)

  // An empty one goes back to the default.
  expect((await put({ template: ' ' })).ok()).toBe(true)
  expect(await messageFor(youTubeLink)).toBe(byDefault)
  await page.reload()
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
