import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  type Route,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { mintDevice } from './helpers/mint-device'
import { openPhoneApp, tapAppLink } from './helpers/paired-phone'
import { SyncService } from './helpers/sync-service'
import { findSong, pageApi } from './helpers/web-app'
import { USAGE_DATA_ANSWER_KEY } from '../src/features/analytics/services/usageDataAnswerKey'

/**
 * The phone app joined by an invite works with the church computer off
 * (CH-403, features/phone-join): it joins through Church Hub Cloud, runs
 * its own copy of the church with the invite's rights, says quietly that
 * the computer is off, and moves to the computer and back by itself, on
 * the same page, nothing changed on either side lost or doubled. The
 * hub's backend is the test's sync service here.
 */

// The PC's WebRTC peer can't resolve Chromium's mDNS names (pc-over-webrtc.spec.ts).
test.use({
  actionTimeout: 30_000,
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const HUB = 'https://hub.radiocrestin.ro'
const s3 = new FakeS3()
const service = new SyncService()
/** The church computer: a server of its own, so the spec can turn it off. */
const pc = new ExtraServer()
const pcEnv = {
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
}

const stamp = Date.now()
const CHURCH = `E2E Biserica ${stamp}`
const SONG = `E2E Cloud Song ${stamp}`
const EDITED = `E2E Edited With The Computer Off ${stamp}`
const ADDED_ON_PC = `E2E Added On The Computer ${stamp}`

/** Whether the phone's internet is cut: nothing of the hub or the computer answers. */
let isOffline = false

/**
 * The hub's backend, answered by the test's sync service (its relay too),
 * and that service at its own address: both let the test's page in, as the
 * hub does the phone app. Its live stream never ends, which a routed
 * answer can't pass on: the phone looks for changes by itself, as it does
 * without one.
 */
async function hubIsTheService(phone: BrowserContext) {
  const answer = async (route: Route) => {
    const { pathname, search } = new URL(route.request().url())
    if (isOffline || pathname.endsWith('/stream')) {
      return route.abort('internetdisconnected')
    }
    const response = await route.fetch({
      url: `${service.url}${pathname.replace(/^\/api/, '')}${search}`,
    })
    return route.fulfill({
      response,
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
    })
  }
  await phone.route(`${HUB}/api/**`, answer)
  await phone.route(`${service.url}/**`, answer)
}

/** Where the app runs: `churchPc`, or `browser` on the phone's own copy. */
const runtime = (app: Page) =>
  app
    .evaluate(() => document.documentElement.dataset.appRuntime)
    .catch(() => null)

async function expectRuntime(app: Page, on: 'churchPc' | 'browser') {
  await expect
    .poll(() => runtime(app), { timeout: 90_000, intervals: [500] })
    .toBe(on)
  await expect(app.getByTestId('phone-menu-button').first()).toBeVisible({
    timeout: 60_000,
  })
}

/** No screen names the address only the app's tunnel answers. */
async function expectNoInternalAddress(app: Page) {
  expect(await app.locator('body').innerText()).not.toContain('.invalid')
}

/** Everything the computer holds is in the cloud. */
async function syncPc(api: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        const status = await (await api.get('/api/sync/status')).json()
        return status.data.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

const titlesOnPc = async (api: APIRequestContext, title: string) => {
  const found = await api.get(
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  return ((await found.json()).data as { title: string }[])
    .map((song) => song.title)
    .filter((found) => found === title)
}

test.describe
  .serial('The phone app with the church computer off', () => {
    test.setTimeout(300_000)

    let invite = ''
    let deviceId = ''
    let phone: BrowserContext
    let app: Page
    /** The song's page, by the church's uuid: the same on every server. */
    let songPage = ''

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      expect(
        (await api.put('/api/remote-access', { data: { enabled: true } })).ok(),
      ).toBe(true)
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url, name: CHURCH },
      })
      expect(connected.status()).toBe(200)
      const song = await api.post('/api/songs', {
        data: {
          title: SONG,
          slides: [{ content: '<p>Amazing grace</p>', sortOrder: 0 }],
        },
      })
      expect(song.ok()).toBe(true)
      const created = await api.post('/api/users', {
        data: {
          name: 'E2E Singer',
          permissions: ['songs.view', 'songs.edit', 'control_room.view'],
        },
      })
      const user = (await created.json()).data.user
      const joinUrl = new URL(await mintDevice(api, user.id, 'E2E phone'))
      invite = `${HUB}${joinUrl.pathname}${joinUrl.hash}`
      const devices = await (await api.get('/api/sync/cloud/devices')).json()
      deviceId = (devices.data as { id: string; name: string }[]).find(
        ({ name }) => name === 'E2E phone',
      )?.id as string
      await syncPc(api)
      await api.dispose()
      await pc.stop()
    })

    test.afterAll(async () => {
      try {
        await phone?.close()
        await pc.dispose()
      } finally {
        await service.dispose()
        await s3.stop()
      }
    })

    test('an invite joins the church through the cloud, with only the invite’s rights', async ({
      browser,
      baseURL,
    }) => {
      const opened = await openPhoneApp(browser, {}, baseURL)
      phone = opened.phone
      app = opened.app
      await hubIsTheService(phone)
      await phone.addInitScript(
        (key) => localStorage.setItem(key, 'declined'),
        USAGE_DATA_ANSWER_KEY,
      )
      await app.reload()
      await tapAppLink(app, invite)

      await expectRuntime(app, 'browser')
      await expect
        .poll(() => findSong(app, SONG), { timeout: 120_000 })
        .toBeTruthy()
      const me = await pageApi(app, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'E2E Singer' })

      // What the invite doesn't give, its own copy of the church doesn't have.
      for (const path of ['/api/users', '/api/schedules']) {
        expect((await pageApi(app, 'GET', path)).status, path).toBe(403)
      }

      await test.step('it says quietly that the computer is off', async () => {
        await app.getByTestId('church-pc-off').first().click()
        await expect(app.getByTestId('church-pc-off-details')).toBeVisible()
        await expectNoInternalAddress(app)
        await app.keyboard.press('Escape')
      })
      await test.step('Settings names the church, not an address', async () => {
        await app.goto('/settings/connection')
        await expectNoInternalAddress(app)
      })
    })

    test('with no internet at all, the joined phone opens its church and edits it', async () => {
      isOffline = true
      await app.goto('/songs')
      await expectRuntime(app, 'browser')
      const id = await findSong(app, SONG)
      const song = await pageApi(app, 'GET', `/api/songs/${id}`)
      const saved = await pageApi(app, 'POST', '/api/songs', {
        ...(song.json?.data as object),
        id,
        title: EDITED,
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)

      await app.goto(`/songs/${id}`)
      await expectRuntime(app, 'browser')
      await expect(app).toHaveURL(/\/songs\/[0-9a-f]{32}$/)
      songPage = new URL(app.url()).pathname
    })

    test('the computer on again: the phone moves to it by itself, on the same page, and its edit is there once', async () => {
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const added = await api.post('/api/songs', {
        data: {
          title: ADDED_ON_PC,
          slides: [{ content: '<p>How sweet</p>', sortOrder: 0 }],
        },
      })
      expect(added.ok()).toBe(true)

      isOffline = false
      await expectRuntime(app, 'churchPc')
      expect(new URL(app.url()).pathname).toBe(songPage)
      await expect(app.getByTestId('church-pc-off')).toHaveCount(0)

      await syncPc(api)
      await expect
        .poll(() => titlesOnPc(api, EDITED), { timeout: 60_000 })
        .toEqual([EDITED])
      expect(await titlesOnPc(api, SONG)).toEqual([])
      expect(await titlesOnPc(api, ADDED_ON_PC)).toEqual([ADDED_ON_PC])
      await api.dispose()
    })

    test('the computer off again: the phone goes on with its own copy, on the same page', async () => {
      await pc.stop()
      await expectRuntime(app, 'browser')
      expect(new URL(app.url()).pathname).toBe(songPage)
      await expect(app.getByText(EDITED).first()).toBeVisible()
      await expect
        .poll(() => findSong(app, ADDED_ON_PC), { timeout: 60_000 })
        .toBeTruthy()
    })

    test('an invite taken back loses the church, the computer off', async () => {
      await app.goto('about:blank')
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const removed = await api.delete(`/api/sync/cloud/devices/${deviceId}`)
      expect(removed.ok(), await removed.text()).toBe(true)
      await api.dispose()
      await pc.stop()

      await app.goto('/songs')
      await expect(app.getByTestId('phone-church-removed')).toBeVisible({
        timeout: 60_000,
      })
      await expect(app.getByTestId('phone-account-row')).toHaveCount(0)
      await expectNoInternalAddress(app)
      // Nothing of the church stays on the phone.
      await expect
        .poll(
          () =>
            app.evaluate(() => [
              localStorage.getItem('church-hub-left-churches') ?? '[]',
              localStorage.getItem('church-hub-church-bindings'),
              localStorage.getItem('church-hub-joined-device'),
            ]),
          { timeout: 30_000 },
        )
        .toEqual(['[]', null, null])
    })
  })
