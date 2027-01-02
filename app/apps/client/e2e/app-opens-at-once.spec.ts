import {
  type Browser,
  type BrowserContext,
  devices,
  expect,
  type Page,
  type Route,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { mintDevice } from './helpers/mint-device'
import { openPhoneApp, tapAppLink } from './helpers/paired-phone'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  onThePc,
  pageApi,
  waitForChurchRead,
} from './helpers/web-app'
import { USAGE_DATA_ANSWER_KEY } from '../src/features/analytics/services/usageDataAnswerKey'

/**
 * Church Hub on a phone or in a browser opens straight into the app and
 * looks for the church computer behind it (CH-503): nothing waits on a start
 * screen for it, and the app moves to it by itself, where the user is, once
 * it answers.
 */

// The PC's WebRTC peer can't resolve Chromium's mDNS names (pc-over-webrtc.spec.ts).
test.use({
  actionTimeout: 30_000,
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** No address on this network: the phone is away from the church. */
const AWAY_COMPUTER = 'http://127.0.0.1:9'
const HUB = 'https://hub.radiocrestin.ro'
const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer(service.url)
const pc = new ExtraServer()
const pcEnv = {
  CHURCH_HUB_SYNC_URL: `${publicApp.url}/api`,
  CHURCH_HUB_SIGNALING_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
}

const stamp = Date.now()
const SONG = `E2E At Once ${stamp}`
const RENAMED = `E2E Changed Before The Move ${stamp}`

const GIVEN_UP = `E2E Given Up Waiting ${stamp}`
const ADDED_LATER = `E2E Added Once Connected ${stamp}`

/** How many songs with the title the computer has. */
async function onComputer(title: string): Promise<number> {
  const api = await pc.adminRequest()
  try {
    const found = await api.get(
      `/api/songs/search?q=${encodeURIComponent(title)}`,
    )
    const { data } = (await found.json()) as { data: { title: string }[] }
    return data.filter((song) => song.title === title).length
  } finally {
    await api.dispose()
  }
}

/** How the computer answers a device's start: at once, or not until let. */
const HOLD_KEY = 'e2e-hold-computer'

/**
 * The computer found, but its answer held while HOLD_KEY is set: by the
 * relay or directly, no connection opens before it is taken.
 */
function holdableComputer(context: BrowserContext) {
  return context.addInitScript((key) => {
    const proto = RTCPeerConnection.prototype
    const take = proto.setRemoteDescription
    proto.setRemoteDescription = async function (
      this: RTCPeerConnection,
      answer: RTCSessionDescriptionInit,
    ) {
      while (localStorage.getItem(key)) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      return Reflect.apply(take, this, [answer])
    }
  }, HOLD_KEY)
}

const holdComputer = (app: Page) =>
  app.evaluate((key) => localStorage.setItem(key, '1'), HOLD_KEY)
const letComputerAnswer = (app: Page) =>
  app.evaluate((key) => localStorage.removeItem(key), HOLD_KEY)

const runtime = (app: Page) =>
  app
    .evaluate(() => document.documentElement.dataset.appRuntime)
    .catch(() => null)

async function expectRuntime(app: Page, on: 'churchPc' | 'browser') {
  await expect
    .poll(() => runtime(app), { timeout: 90_000, intervals: [100] })
    .toBe(on)
}

/** The page is the same one since `mark`: it didn't start over. */
const mark = (app: Page) =>
  app.evaluate(() => Object.assign(window, { e2eSamePage: true }) && undefined)
const isSamePage = (app: Page) => app.evaluate(() => 'e2eSamePage' in window)

/** The hub's backend, answered by the test's sync service, for a phone. */
async function hubIsTheService(phone: BrowserContext) {
  const answer = async (route: Route) => {
    const { pathname, search } = new URL(route.request().url())
    if (pathname.endsWith('/stream')) return route.abort()
    const response = await route
      .fetch({
        url: `${service.url}${pathname.replace(/^\/api/, '')}${search}`,
      })
      .catch(() => null)
    if (!response) return route.abort().catch(() => {})
    return route.fulfill({
      response,
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
    })
  }
  await phone.route(`${HUB}/api/**`, answer)
  await phone.route(`${service.url}/**`, answer)
  await phone.route(`${publicApp.url}/api/**`, answer)
}

/** A phone's speed: this computer's CPU is several times a phone's. */
async function slowLikeAPhone(app: Page) {
  const devtools = await app.context().newCDPSession(app)
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: 4 })
}

/** Ms from opening the app on its songs until they are there to use. */
async function timeStart(app: Page): Promise<number> {
  const since = Date.now()
  await app.goto(new URL('/songs', app.url()).href, { waitUntil: 'commit' })
  await expect(app.getByTestId('song-card').first()).toBeVisible({
    timeout: 120_000,
  })
  return Date.now() - since
}

const RUNS = 5
let filmedSince = 0
const times: string[] = []
async function recordStarts(name: string, app: Page) {
  const taken: number[] = []
  for (let run = 0; run < RUNS; run++) {
    taken.push(await timeStart(app))
    await app.waitForTimeout(3000)
  }
  const sorted = [...taken].sort((a, b) => a - b)
  times.push(
    `${name}: median ${sorted[Math.floor(RUNS / 2)]} ms (${taken.join(', ')}), film ${Date.now() - filmedSince}`,
  )
}

test.describe
  .serial('Church Hub opens at once, looking for the church computer behind', () => {
    test.setTimeout(600_000)

    let invite = ''
    let joinUrl = ''
    let song = { uuid: '' }
    let phone: BrowserContext
    let app: Page
    let web: BrowserContext
    let webPage: Page

    async function joinOnPhone(browser: Browser, baseURL?: string) {
      const opened = await openPhoneApp(
        browser,
        { videoDir: process.env.E2E_FILM },
        baseURL,
      )
      filmedSince = Date.now()
      phone = opened.phone
      app = opened.app
      await hubIsTheService(phone)
      await holdableComputer(phone)
      await phone.addInitScript(
        (key) => localStorage.setItem(key, 'declined'),
        USAGE_DATA_ANSWER_KEY,
      )
      await app.reload()
      await tapAppLink(app, invite)
      await expectRuntime(app, 'browser')
      await waitForChurchRead(app)
    }

    async function joinInBrowser(browser: Browser) {
      web = await browser.newContext({ ...devices['Pixel 7'] })
      await holdableComputer(web)
      webPage = await web.newPage()
      await webPage.goto(joinUrl)
      await expectRuntime(webPage, 'browser')
      await waitForChurchRead(webPage)
    }

    test.beforeAll(async ({ browser, baseURL }) => {
      test.setTimeout(900_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      await api.put('/api/remote-access', { data: { enabled: true } })
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: pcEnv.CHURCH_HUB_SYNC_URL },
      })
      expect(connected.status()).toBe(200)
      const added = await api.post('/api/songs', {
        data: {
          title: SONG,
          slides: [{ content: '<p>Amazing grace</p>', sortOrder: 0 }],
        },
      })
      expect(added.ok()).toBe(true)
      song = (await added.json()).data
      const created = await api.post('/api/users', {
        data: {
          name: 'E2E Singer',
          permissions: ['songs.view', 'songs.edit', 'control_room.view'],
        },
      })
      const { id } = (await created.json()).data.user
      const link = new URL(await mintDevice(api, id, 'E2E phone'))
      invite = `${HUB}${link.pathname}${link.hash}`
      joinUrl = await mintDevice(api, id, 'E2E browser')
      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now', { maxRetries: 2 })
            const status = await (await api.get('/api/sync/status')).json()
            return status.data.pendingCount
          },
          { timeout: 180_000, intervals: [500, 1000, 2000] },
        )
        .toBe(0)
      await api.dispose()
      await pc.stop()
      await joinOnPhone(browser, baseURL)
      await joinInBrowser(browser)
    })

    test.afterAll(async () => {
      if (times.length) process.stdout.write(`\n${times.join('\n')}\n`)
      try {
        await phone?.close()
        await web?.close()
        await publicApp.stop()
        await pc.dispose()
      } finally {
        await service.dispose()
        await s3.stop()
      }
    })

    for (const [name, page] of [
      ['phone', () => app],
      ['browser', () => webPage],
    ] as const) {
      test(`the computer off: the ${name} opens straight on its songs`, async () => {
        await page().goto(new URL('/songs', page().url()).href)
        await expect(page().getByTestId('song-card').first()).toBeVisible()
        await expect(page().locator('#loading-screen')).toHaveCount(0)
        expect(await runtime(page())).toBe('browser')
        if (name === 'browser') return
        // Never that it is connected: what it says now is that it is off.
        await expect(page().getByTestId('church-pc-off')).toBeVisible()
      })
    }

    test('the computer on, slow to answer: the phone is used meanwhile, then moves to it on the same page', async () => {
      await holdComputer(app)
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const songPage = `/songs/${song.uuid}`
      await app.goto(new URL(songPage, app.url()).href)
      await expect(app.getByText('Amazing grace').first()).toBeVisible()
      await expect(app.locator('#loading-screen')).toHaveCount(0)
      expect(await runtime(app)).toBe('browser')
      await expect(app.getByTestId('church-pc-looking')).toBeVisible()
      await expect(app.getByTestId('church-pc-off')).toHaveCount(0)
      await mark(app)

      // Changed in the last moment, on the phone's own copy.
      await expect.poll(() => findSong(app, SONG)).toBeTruthy()
      const id = await findSong(app, SONG)
      const own = (await pageApi(app, 'GET', `/api/songs/${id}`)).json?.data
      const renamed = await pageApi(app, 'POST', '/api/songs', {
        ...(own as object),
        title: RENAMED,
      })
      expect(renamed.status).toBe(200)

      await test.step('a dialog open is not taken from the user', async () => {
        await app.getByTestId('church-pc-looking').click()
        await expect(app.getByTestId('church-pc-looking-details')).toBeVisible()
        await app.keyboard.press('Escape')
        await app.evaluate(() => {
          const dialog = document.createElement('dialog')
          dialog.id = 'e2e-open'
          document.body.append(dialog)
          dialog.showModal()
        })
        await letComputerAnswer(app)
        // The computer answers, and the app keeps still: time is what is tested.
        await app.waitForTimeout(6000)
        expect(await runtime(app)).toBe('browser')
        await app.evaluate(() => document.getElementById('e2e-open')?.remove())
      })

      await expectRuntime(app, 'churchPc')
      expect(await isSamePage(app)).toBe(true)
      expect(new URL(app.url()).pathname).toBe(songPage)
      await expect(app.getByText('Amazing grace').first()).toBeVisible()
      await expect(app.getByTestId('church-pc-looking')).toHaveCount(0)
      await expect(app.getByTestId('church-pc-off')).toHaveCount(0)

      // What was changed just before is on the computer, once.
      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now', { maxRetries: 2 })
            return onComputer(RENAMED)
          },
          { timeout: 90_000, intervals: [500, 1000, 2000] },
        )
        .toBe(1)
      expect(await onComputer(SONG)).toBe(0)
      await api.dispose()
    })

    test('the computer on: the browser opens at once too, and moves to it on the same page', async () => {
      await holdComputer(webPage)
      await webPage.goto(new URL('/songs', webPage.url()).href)
      await expect(webPage.getByTestId('song-card').first()).toBeVisible()
      await expect(webPage.locator('#loading-screen')).toHaveCount(0)
      expect(await runtime(webPage)).toBe('browser')
      await mark(webPage)
      await letComputerAnswer(webPage)
      await expectRuntime(webPage, 'churchPc')
      expect(await isSamePage(webPage)).toBe(true)
      await expect(webPage.getByTestId('song-card').first()).toBeVisible()
      // On the computer: only it serves the church's music.
      expect(await onThePc(webPage)).toBe(true)
    })

    test('a phone paired by code opens before its computer answers, and says so while it can’t be reached', async ({
      browser,
      baseURL,
    }) => {
      await pc.stop()
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const room = await api.put('/api/remote-access', {
        data: { enabled: true },
      })
      const { relay, secret } = (await room.json()).data
      const created = await api.post('/api/users', {
        data: {
          name: 'E2E Paired',
          permissions: ['songs.view', 'songs.create'],
        },
      })
      const { token } = (await created.json()).data
      await api.dispose()
      const { phone: pairedPhone, app: paired } = await openPhoneApp(
        browser,
        {
          pairing: {
            token,
            pairing: { relay, room: secret },
            computer: AWAY_COMPUTER,
          },
          videoDir: process.env.E2E_FILM,
        },
        baseURL,
      )
      // The relay answers a phone's own HTTP client, which asks no CORS.
      await hubIsTheService(pairedPhone)
      await holdableComputer(pairedPhone)
      await paired.reload()
      const songs = paired.getByTestId('song-card')
      /** Adds a song as the phone's page does: the answer, or that it failed within `ms`. */
      const addSong = (title: string, ms = 15_000) =>
        paired.evaluate(
          ({ api, title, ms }) =>
            fetch(`${api}/api/songs`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title,
                slides: [{ content: '<p>Given up</p>', sortOrder: 0 }],
              }),
              signal: AbortSignal.timeout(ms),
            }).then(
              ({ status }) => status,
              () => 'failed' as const,
            ),
          { api: AWAY_COMPUTER, title, ms },
        )
      const startScreen = paired.locator('#loading-screen')
      // Its first connection is the start screen's.
      await expect(songs.first()).toBeVisible({ timeout: 60_000 })

      await test.step('the computer slow to answer: the app is there, its songs come in on the same page', async () => {
        await holdComputer(paired)
        await paired.reload()
        await expect(paired.getByTestId('church-pc-looking')).toBeVisible()
        await expect(startScreen).toHaveCount(0)
        await expect(songs).toHaveCount(0)
        await mark(paired)
        // Given up before the computer answers: said to have failed, so never made.
        expect(await addSong(GIVEN_UP, 300)).toBe('failed')
        await letComputerAnswer(paired)
        await expect(songs.first()).toBeVisible()
        expect(await addSong(ADDED_LATER)).toBe(201)
        expect(await onComputer(ADDED_LATER)).toBe(1)
        expect(await onComputer(GIVEN_UP)).toBe(0)
        await expect(paired.getByTestId('church-pc-looking')).toHaveCount(0)
        expect(await isSamePage(paired)).toBe(true)
      })

      await test.step('the computer off: the app says so, and goes on by itself once it is on', async () => {
        await pc.stop()
        await paired.reload()
        await expect(paired.getByTestId('church-pc-away')).toBeVisible()
        await expect(startScreen).toHaveCount(0)
        await mark(paired)
        await pc.start(pcEnv)
        await expect(songs.first()).toBeVisible({ timeout: 90_000 })
        await expect(paired.getByTestId('church-pc-away')).toHaveCount(0)
        expect(await isSamePage(paired)).toBe(true)
      })
      await pairedPhone.close()
    })

    test('how long a start takes (a measurement)', async () => {
      test.skip(
        !process.env.E2E_START_TIMES,
        'A measurement: run it with E2E_START_TIMES=1',
      )
      await pc.stop()
      await expectRuntime(app, 'browser')
      await expectRuntime(webPage, 'browser')
      await slowLikeAPhone(app)
      await slowLikeAPhone(webPage)
      await recordStarts('phone, computer off', app)
      await recordStarts('browser, computer off', webPage)
      await pc.start(pcEnv)
      await expectRuntime(app, 'churchPc')
      await recordStarts('phone, computer on', app)
      await recordStarts('browser, computer on', webPage)
      await holdComputer(app)
      await holdComputer(webPage)
      await recordStarts('phone, computer slow to answer', app)
      await recordStarts('browser, computer slow to answer', webPage)
      await letComputerAnswer(app)
      await letComputerAnswer(webPage)
    })
  })
