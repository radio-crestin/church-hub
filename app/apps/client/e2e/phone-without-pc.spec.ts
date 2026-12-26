import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  type Route,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { mintDevice } from './helpers/mint-device'
import { openPhoneApp, tapAppLink } from './helpers/paired-phone'
import { SyncService } from './helpers/sync-service'
import { findSong, pageApi, waitForChurchRead } from './helpers/web-app'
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
const google = new FakeGoogle()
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
const ON_THE_PHONE = `E2E Changed On The Phone ${stamp}`
const ON_THE_COMPUTER = `E2E Changed On The Computer ${stamp}`
const WRITTEN_OFFLINE = `E2E Written With No Internet ${stamp}`
const PROGRAM = `E2E Program ${stamp}`
const ITEM_ON_PHONE = `E2E Item From The Phone ${stamp}`
const ITEM_ON_COMPUTER = `E2E Item From The Computer ${stamp}`
const HALF_WRITTEN = `E2E Half Written ${stamp}`
const DECK = `E2E Deck ${stamp}`
const OTHER_DECK = `E2E Other Deck ${stamp}`

/** A Bible only this church has. */
const BIBLE = {
  name: `E2E Biblia Bisericii ${stamp}`,
  abbreviation: `E2E${stamp}`,
  language: 'ro',
  xmlContent: `<?xml version="1.0"?><bible translation="E2E"><testament name="New">
    <book number="43"><chapter number="3"><verse number="16">Versetul bisericii ${stamp}</verse></chapter></book>
  </testament></bible>`,
}

/** Whether the phone's internet is cut: nothing of the hub or the computer answers. */
let isOffline = false
/** Cut once the invite is accepted: before the church's data came. */
let isCutAfterInvite = false
/** Cut once the church is found: before its library came. */
let isLibraryCut = false
/** Cut for the church's cloud chat alone. */
let isChatCut = false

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
    const isCut =
      isOffline ||
      (isCutAfterInvite && pathname.includes('/sync/read/')) ||
      (isLibraryCut &&
        pathname.includes('/sync/read/') &&
        !pathname.endsWith('/head.json')) ||
      (isChatCut && pathname.includes('/chat/churches/'))
    if (isCut || pathname.endsWith('/stream')) {
      return route.abort('internetdisconnected')
    }
    // Null: the page left meanwhile (the chat's log is asked for longer).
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
}

/** The phone app just installed, on a phone of its own. */
async function newPhone(browser: Browser, baseURL?: string) {
  const { phone, app } = await openPhoneApp(browser, {}, baseURL)
  await hubIsTheService(phone)
  await phone.addInitScript(
    (key) => localStorage.setItem(key, 'declined'),
    USAGE_DATA_ANSWER_KEY,
  )
  await app.reload()
  return app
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
  await expect(app.locator('[data-phone-top-bar]').first()).toBeVisible({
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
        // The server may close a connection left idle just as it is used again.
        await api.post('/api/sync/now', { maxRetries: 2 })
        const status = await (await api.get('/api/sync/status')).json()
        return status.data.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

interface Bible {
  id: number
  abbreviation: string
}

/** The church's own Bible among a server's, and its one book. */
async function churchBible(get: (path: string) => Promise<unknown>) {
  const bibles = (await get('/api/bible/translations')) as Bible[] | undefined
  const bible = bibles?.find(
    ({ abbreviation }) => abbreviation === BIBLE.abbreviation,
  )
  if (!bible) return null
  const books = (await get(`/api/bible/books/${bible.id}`)) as { id: number }[]
  return { bible: bible.id, books: books.map(({ id }) => id) }
}

/** The computer's own copies of a message in Everyone's chat. */
const messagesOnPc = async (api: APIRequestContext, text: string) => {
  const list = await (await api.get('/api/chat/rooms/1/messages')).json()
  return JSON.stringify(list.data).split(text).length - 1
}

const titlesOnPc = async (api: APIRequestContext, title: string) => {
  const found = await api.get(
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  return ((await found.json()).data as { title: string }[])
    .map((song) => song.title)
    .filter((found) => found === title)
}

/** What a program holds, in order: its songs' titles, its slides' text. */
const itemsOf = (program: unknown) =>
  (
    program as {
      items: { song: { title: string } | null; slideContent: string | null }[]
    }
  ).items.map(({ song, slideContent }) => song?.title ?? slideContent)

/** The programs' Slides items, by the text of their first slide. */
async function findDeck(
  get: (path: string) => Promise<unknown>,
  programId: number | undefined,
  text: string,
) {
  const { items } = (await get(`/api/schedules/${programId}`)) as {
    items: { id: number; itemType: string; itemConfig: unknown }[]
  }
  return items.find(
    ({ itemType, itemConfig }) =>
      itemType === 'slides' &&
      JSON.stringify(itemConfig).includes(`${text} 1<`),
  )
}

/** A deck of three slides, each with its number. */
const deckOf = (name: string, text: string) => ({
  slides: [1, 2, 3].map((n) => ({
    id: `${name}-${n}-${stamp}`,
    kind: 'title',
    elements: [
      {
        id: `${name}-text-${n}`,
        type: 'text',
        x: 160,
        y: 390,
        w: 1600,
        h: 300,
        html: `<p>${text} ${n}</p>`,
        fontSize: 88,
      },
    ],
  })),
})

/** The page is the same one since `mark`: it didn't start over. */
const mark = (app: Page) =>
  app.evaluate(() => Object.assign(window, { e2eSamePage: true }) && undefined)
const isSamePage = (app: Page) => app.evaluate(() => 'e2eSamePage' in window)

/** The clock goes on by `minutes`, from here to the next start. */
const letPass = (app: Page, minutes: number) =>
  app.evaluate((ms) => {
    const now = Date.now
    Date.now = () => now() + ms
  }, minutes * 60_000)

test.describe
  .serial('The phone app with the church computer off', () => {
    test.setTimeout(300_000)

    let invite = ''
    let churchId = ''
    let deviceId = ''
    /** Another person's: they may edit the programs. */
    let leaderInvite = ''
    /** Of someone who may open every page of the church's library. */
    let readerInvite = ''
    let program = { id: 0, uuid: '' }
    let phone: BrowserContext
    let app: Page
    /** The song's page, by the church's uuid: the same on every server. */
    let songPage = ''
    let bibleOnPc: Awaited<ReturnType<typeof churchBible>> = null
    /** The leader's, joined with an older version of the app. */
    let olderPhone: Page

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      google.account = {
        sub: 'google-phone-owner',
        email: 'phone.owner@example.com',
      }
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        SYNC_COMPACT_AFTER: '100000',
      })
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      expect(
        (await api.put('/api/remote-access', { data: { enabled: true } })).ok(),
      ).toBe(true)
      // The church's owner connects it, and names it.
      const signIn = await api.post('/api/sync/cloud/owner/sign-in', {
        data: {
          intent: 'connect',
          profile: { name: CHURCH, city: 'Cluj-Napoca', country: 'RO' },
        },
      })
      expect(signIn.status()).toBe(200)
      await followSignIn((await signIn.json()).data.authUrl)
      await expect
        .poll(
          async () =>
            (await (await api.get('/api/sync/status')).json()).data.cloud
              ?.profile?.name,
          { timeout: 60_000 },
        )
        .toBe(CHURCH)
      const { data: status } = await (await api.get('/api/sync/status')).json()
      churchId = status.cloud.churchId
      expect(churchId).toBeTruthy()
      const song = await api.post('/api/songs', {
        data: {
          title: SONG,
          slides: [{ content: '<p>Amazing grace</p>', sortOrder: 0 }],
        },
      })
      expect(song.ok()).toBe(true)
      const bible = await api.post('/api/bible/translations', { data: BIBLE })
      expect(bible.ok(), await bible.text()).toBe(true)
      const created = await api.post('/api/users', {
        data: {
          name: 'E2E Singer',
          permissions: [
            'songs.view',
            'songs.edit',
            'bible.view',
            'control_room.view',
            'control_room.control',
            'chat.use',
          ],
        },
      })
      const user = (await created.json()).data.user
      const joinUrl = new URL(await mintDevice(api, user.id, 'E2E phone'))
      invite = `${HUB}${joinUrl.pathname}${joinUrl.hash}`
      const devices = await (await api.get('/api/sync/cloud/devices')).json()
      deviceId = (devices.data as { id: string; name: string }[]).find(
        ({ name }) => name === 'E2E phone',
      )?.id as string
      const scheduled = await api.post('/api/schedules', {
        data: { title: PROGRAM },
      })
      program = (await scheduled.json()).data
      const item = await api.post(`/api/schedules/${program.id}/items`, {
        data: { songId: (await song.json()).data.id },
      })
      expect(item.status(), await item.text()).toBe(201)
      const leader = await api.post('/api/users', {
        data: {
          name: 'E2E Leader',
          permissions: ['songs.view', 'programs.view', 'programs.edit'],
        },
      })
      const leaderUrl = new URL(
        await mintDevice(
          api,
          (await leader.json()).data.user.id,
          'E2E leader phone',
        ),
      )
      leaderInvite = `${HUB}${leaderUrl.pathname}${leaderUrl.hash}`
      const reader = await api.post('/api/users', {
        data: {
          name: 'E2E Reader',
          permissions: [
            'songs.view',
            'bible.view',
            'programs.view',
            'displays.view',
          ],
        },
      })
      const readerUrl = new URL(
        await mintDevice(
          api,
          (await reader.json()).data.user.id,
          'E2E reader phone',
        ),
      )
      readerInvite = `${HUB}${readerUrl.pathname}${readerUrl.hash}`
      await syncPc(api)
      const get = async (path: string) =>
        (await (await api.get(path)).json()).data
      bibleOnPc = await churchBible(get)
      expect(bibleOnPc?.books).toHaveLength(1)
      // Its Bibles are in the cloud too.
      await expect
        .poll(
          async () =>
            (
              await api.get('/api/settings/app_settings/cloud_bibles_published')
            ).text(),
          { timeout: 90_000 },
        )
        .toContain(BIBLE.abbreviation)
      await api.dispose()
      await pc.stop()
    })

    test.afterAll(async () => {
      try {
        await phone?.close()
        await olderPhone?.context().close()
        await pc.dispose()
      } finally {
        await service.dispose()
        await google.stop()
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

      await test.step('no internet: it says so, and what to press', async () => {
        isOffline = true
        await tapAppLink(app, invite)
        await expect(app.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'joinFailed.offline',
          { timeout: 15_000 },
        )
      })
      await test.step('cut in the middle of joining: it says so again', async () => {
        isOffline = false
        isCutAfterInvite = true
        await app.getByTestId('session-notice').getByRole('button').click()
        const retry = app.locator('#loading-retry')
        await expect(retry).toBeVisible({ timeout: 30_000 })
        await expectNoInternalAddress(app)
        isCutAfterInvite = false
        await retry.click()
      })

      await expectRuntime(app, 'browser')
      // Its whole library comes first: a minute on two cores, more on a busy machine.
      await expect
        .poll(() => findSong(app, SONG), { timeout: 240_000 })
        .toBeTruthy()
      const me = await pageApi(app, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'E2E Singer' })

      // What the invite doesn't give, its own copy of the church doesn't have.
      for (const path of ['/api/users', '/api/schedules']) {
        expect((await pageApi(app, 'GET', path)).status, path).toBe(403)
      }

      await test.step('the church’s own Bible opens, at the same address as on the computer', async () => {
        const get = async (path: string) =>
          (await pageApi(app, 'GET', path)).json?.data
        await expect
          .poll(() => churchBible(get), { timeout: 120_000 })
          .toEqual(bibleOnPc)
      })
      await test.step('it says quietly that the computer is off', async () => {
        await app.getByTestId('church-pc-off').first().click()
        await expect(app.getByTestId('church-pc-off-details')).toBeVisible()
        await expectNoInternalAddress(app)
        await app.keyboard.press('Escape')
      })
      await test.step('the sign stands whole in a small phone’s top bar, before the page’s own buttons', async () => {
        await app.setViewportSize({ width: 360, height: 740 })
        await app.goto(`/songs/${await findSong(app, SONG)}`)
        const actions = app.getByTestId('page-header-actions')
        await expect(actions.getByRole('button').nth(2)).toBeVisible({
          timeout: 30_000,
        })
        await expect(actions.getByRole('button').first()).toHaveAttribute(
          'data-testid',
          'church-pc-off',
        )
        const boxOf = async (part: Locator) => {
          const box = await part.boundingBox()
          if (!box) throw new Error('not shown')
          return { ...box, right: box.x + box.width }
        }
        const sign = await boxOf(app.getByTestId('church-pc-off'))
        expect(sign).toMatchObject({ width: 44, height: 44 })
        const title = await boxOf(app.getByTestId('page-title'))
        expect(title.width).toBeGreaterThan(100)
        expect(title.right).toBeLessThanOrEqual(sign.x)
        const bar = await boxOf(actions)
        expect(bar.height).toBe(44)
        expect(bar.right).toBeLessThanOrEqual(360)
      })
      await test.step('a page that needs the computer says so, under its own name', async () => {
        for (const [path, name] of [
          ['/music', 'Music'],
          ['/mixing', 'Mixing'],
          ['/present', 'Control room'],
        ]) {
          await app.goto(path)
          await expect(app.getByTestId('church-pc-page-state')).toBeVisible({
            timeout: 30_000,
          })
          await expect(app.getByTestId('page-title')).toHaveText(name)
        }
      })
      await test.step('a song shown on the projector says the computer isn’t there', async () => {
        await app.goto(`/songs/${await findSong(app, SONG)}`)
        await app
          .getByTestId(/^song-slide-\d+$/)
          .first()
          .click()
        await expect(
          app.getByText('The church computer isn’t answering'),
        ).toBeVisible({ timeout: 30_000 })
        const { json } = await pageApi(app, 'GET', '/api/presentation/state')
        expect(json?.data).toMatchObject({ temporaryContent: null })
      })
      await test.step('it opens on the songs, not on the control room', async () => {
        await app.goto('/')
        await expectRuntime(app, 'browser')
        await expect(app).toHaveURL(/\/songs(\?|$)/)
      })
      await test.step('the account’s menu names the church, not an address, and offers nobody else’s account', async () => {
        await app.getByTestId('phone-menu-button').first().click()
        await app.getByRole('button', { name: /^(Account|Cont)$/ }).click()
        const menu = app.getByRole('menu')
        await expect(menu).toContainText(CHURCH)
        await expect(menu).toContainText('E2E Singer')
        // Its own copy knows the others' names (chat), asked for after the menu did.
        const others = await pageApi(app, 'GET', '/api/auth/local-users')
        expect(others.json?.data).not.toHaveLength(1)
        await expect(menu).not.toContainText(/Switch user|Schimbă utilizatorul/)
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

    test('the same song changed on both sides at once: the newest shows, the other one tap away', async () => {
      const id = await findSong(app, EDITED)
      isOffline = true
      const song = (await pageApi(app, 'GET', `/api/songs/${id}`)).json
        ?.data as object
      const onPhone = { ...song, id, title: ON_THE_PHONE }
      expect((await pageApi(app, 'POST', '/api/songs', onPhone)).status).toBe(
        200,
      )
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const found = await (
        await api.get(`/api/songs/search?q=${encodeURIComponent(EDITED)}`)
      ).json()
      const idOnPc = (found.data as { id: number; title: string }[]).find(
        ({ title }) => title === EDITED,
      )?.id
      const songOnPc = (await (await api.get(`/api/songs/${idOnPc}`)).json())
        .data
      const saved = await api.post('/api/songs', {
        data: { ...songOnPc, title: ON_THE_COMPUTER },
      })
      expect(saved.ok(), await saved.text()).toBe(true)
      await syncPc(api)

      isOffline = false
      await expectRuntime(app, 'churchPc')
      const notice = app.getByTestId('other-version')
      await expect(notice).toBeVisible({ timeout: 90_000 })
      // The phone's version is told by whose it is.
      await expect(notice).toContainText('The other: E2E Singer,')
      await expect(app.getByText(ON_THE_COMPUTER).first()).toBeVisible()
      await app.getByTestId('other-version-show').click()
      await expect(app.getByText(ON_THE_PHONE).first()).toBeVisible()
      await app.getByTestId('other-version-keep').click()
      await expect(notice).toHaveCount(0)

      await syncPc(api)
      expect(await titlesOnPc(api, ON_THE_PHONE)).toEqual([ON_THE_PHONE])
      expect(await titlesOnPc(api, ON_THE_COMPUTER)).toEqual([])
      await api.dispose()
      await pc.stop()
      await expectRuntime(app, 'browser')
    })

    test('a message written with no internet is sent once, though the phone moved to the computer meanwhile', async () => {
      await service.runScript('setChatLog.ts', [churchId, 'on'])
      const written = app
        .getByTestId('chat-message')
        .filter({ hasText: WRITTEN_OFFLINE })
      // The service sees the switch within its church cache's 15 s.
      await expect(async () => {
        await app.goto('/chat')
        await expect(app.getByTestId('chat-input')).toBeEditable({
          timeout: 10_000,
        })
      }).toPass({ timeout: 90_000 })
      // It fills the screen under the line on top: the box to write is low.
      const box = await app.getByTestId('chat-input').boundingBox()
      expect(box?.y).toBeGreaterThan((app.viewportSize()?.height ?? 0) * 0.7)

      isOffline = true
      await app.getByTestId('chat-input').fill(WRITTEN_OFFLINE)
      await app.getByTestId('chat-send').click()
      await expect(written.getByTestId('chat-message-pending')).toBeVisible()

      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      // The phone is on the computer before the message could go.
      isChatCut = true
      isOffline = false
      await expectRuntime(app, 'churchPc')
      expect(await messagesOnPc(api, WRITTEN_OFFLINE)).toBe(0)
      isChatCut = false
      await expect
        .poll(() => messagesOnPc(api, WRITTEN_OFFLINE), { timeout: 60_000 })
        .toBe(1)
      await expect(written).toHaveCount(1)
      await expect(written.getByTestId('chat-message-pending')).toHaveCount(0)
      await api.dispose()
      await pc.stop()
      await expectRuntime(app, 'browser')
    })

    test('a program opens with the computer off, and what the phone and the computer each add to it is there once, on the same page', async ({
      browser,
      baseURL,
    }) => {
      const opened = await openPhoneApp(browser, {}, baseURL)
      const leader = opened.app
      try {
        await hubIsTheService(opened.phone)
        await opened.phone.addInitScript(
          (key) => localStorage.setItem(key, 'declined'),
          USAGE_DATA_ANSWER_KEY,
        )
        await leader.reload()
        await tapAppLink(leader, leaderInvite)
        await expectRuntime(leader, 'browser')
        const findProgram = async () =>
          (
            (await pageApi(leader, 'GET', '/api/schedules')).json?.data as
              | { id: number; title: string }[]
              | undefined
          )?.find(({ title }) => title === PROGRAM)?.id
        // A page opened anew while the church is still read reads it from the start.
        await waitForChurchRead(leader)
        expect(await findProgram()).toBeTruthy()
        const programPage = `/schedules/${program.uuid}`
        await leader.goto(programPage)
        await expect(leader.getByText(ON_THE_PHONE).first()).toBeVisible({
          timeout: 30_000,
        })

        isOffline = true
        const added = await pageApi(
          leader,
          'POST',
          `/api/schedules/${await findProgram()}/items`,
          { slideType: 'announcement', slideContent: ITEM_ON_PHONE },
        )
        expect(added.status, JSON.stringify(added.json)).toBe(201)
        await pc.start(pcEnv)
        const api = await pc.adminRequest()
        const addedOnPc = await api.post(`/api/schedules/${program.id}/items`, {
          data: { slideType: 'announcement', slideContent: ITEM_ON_COMPUTER },
        })
        expect(addedOnPc.status(), await addedOnPc.text()).toBe(201)
        await syncPc(api)

        isOffline = false
        await expectRuntime(leader, 'churchPc')
        expect(new URL(leader.url()).pathname).toBe(programPage)
        await syncPc(api)
        const both = [ON_THE_PHONE, ITEM_ON_COMPUTER, ITEM_ON_PHONE].sort()
        await expect
          .poll(
            async () => {
              const got = await api.get(`/api/schedules/${program.id}`)
              return itemsOf((await got.json()).data).sort()
            },
            { timeout: 60_000 },
          )
          .toEqual(both)

        await api.dispose()
        await pc.stop()
        await expectRuntime(leader, 'browser')
        expect(new URL(leader.url()).pathname).toBe(programPage)
        await expect
          .poll(
            async () => {
              const id = await findProgram()
              const got = await pageApi(leader, 'GET', `/api/schedules/${id}`)
              return itemsOf(got.json?.data).sort()
            },
            { timeout: 60_000 },
          )
          .toEqual(both)
      } finally {
        isOffline = false
        await opened.phone.close()
      }
    })

    test('a phone that joined with an older version of the app opens its church, the computer off', async ({
      browser,
      baseURL,
    }) => {
      olderPhone = await newPhone(browser, baseURL)
      // What v0.1.118 kept: the invite's token and the computer's room, not its church.
      const pairing = await app.evaluate(() =>
        localStorage.getItem('church-hub-remote-pairing'),
      )
      const joined = {
        token: new URLSearchParams(new URL(leaderInvite).hash.slice(1)).get(
          't',
        ),
        churchName: CHURCH,
      }
      await olderPhone.evaluate(
        ([pairing, joined]) => {
          localStorage.setItem('church-hub-api-url', 'http://church-pc.invalid')
          localStorage.setItem('church-hub-remote-pairing', pairing)
          localStorage.setItem('church-hub-joined-device', joined)
        },
        [pairing ?? '', JSON.stringify(joined)],
      )
      await olderPhone.goto('/schedules')
      await expectRuntime(olderPhone, 'browser')
      await expect(olderPhone.getByText(PROGRAM).first()).toBeVisible({
        timeout: 240_000,
      })
      await expect(
        olderPhone.getByTestId('church-pc-off').first(),
      ).toBeVisible()
      await expectNoInternalAddress(olderPhone)
    })

    test('the slides editor stays on its deck and slide as the phone moves to the computer and back', async () => {
      await pc.start(pcEnv)
      const api = await pc.adminRequest()
      const onPc = async (path: string) =>
        (await (await api.get(path)).json()).data
      const onPhone = async (path: string) =>
        (await pageApi(olderPhone, 'GET', path)).json?.data
      const editor = olderPhone.getByTestId('deck-editor')
      const slide = (n: number) =>
        editor.getByTestId('deck-editor-slide').nth(n - 1)
      /** The second slide of the deck open, by an address every server knows. */
      const expectSecondSlide = async () => {
        await expect(slide(2)).toHaveAttribute('data-selected', 'true', {
          timeout: 60_000,
        })
        await expect(slide(2)).toHaveAttribute(
          'data-slide-id',
          `deck-2-${stamp}`,
        )
        await expect(editor.getByTestId('deck-editor-canvas')).toContainText(
          `${DECK} 2`,
        )
        await expect(olderPhone).toHaveURL(
          new RegExp(
            `/schedules/${program.uuid}/slides/deck-\\d-${stamp}\\?slide=1$`,
          ),
        )
      }
      // The other deck was first on the computer: the ids there are others.
      for (const slides of [
        deckOf('other', OTHER_DECK),
        deckOf('deck', DECK),
      ]) {
        const added = await api.post(`/api/schedules/${program.id}/items`, {
          data: { slides },
        })
        expect(added.status(), await added.text()).toBe(201)
      }
      await expectRuntime(olderPhone, 'churchPc')

      await test.step('opened on the computer', async () => {
        const deck = await findDeck(onPc, program.id, DECK)
        await olderPhone.goto(`/schedules/${program.id}/slides/${deck?.id}`)
        await expectRuntime(olderPhone, 'churchPc')
        await slide(2).click()
        await expectSecondSlide()
        await syncPc(api)
      })
      await test.step('text typed as the computer goes off is saved once it is on again, the page as it is', async () => {
        const says = (status: string) =>
          olderPhone.getByText(status, { exact: true })
        await mark(olderPhone)
        const box = editor.getByTestId('deck-editor-element')
        await box.click()
        await expect(box).toHaveAttribute('data-selected', 'true')
        await box.dblclick()
        await expect(
          olderPhone.getByTestId('deck-editor-text-input'),
        ).toBeFocused()
        await olderPhone.keyboard.press('ControlOrMeta+End')
        await olderPhone.keyboard.type(' a')
        await pc.stop()
        await expect(olderPhone.getByTestId('church-pc-gone')).toBeVisible({
          timeout: 60_000,
        })
        await olderPhone.keyboard.type('b')
        await expect(says('Not saved')).toBeVisible({ timeout: 60_000 })
        // No field holds the page any more: the unsaved deck does.
        await olderPhone.keyboard.press('Escape')
        await pc.start(pcEnv)
        await expect(says('Saved')).toBeVisible({ timeout: 90_000 })
        expect(await isSamePage(olderPhone)).toBe(true)
        expect(
          JSON.stringify(await findDeck(onPc, program.id, DECK)),
        ).toContain(`${DECK} 2 ab<`)
        await syncPc(api)
      })
      const idOnPc = (await findDeck(onPc, program.id, DECK))?.id
      await test.step('the computer off', async () => {
        await pc.stop()
        await expectRuntime(olderPhone, 'browser')
        await expectSecondSlide()
        const programs = (await onPhone('/api/schedules')) as {
          id: number
          uuid: string
        }[]
        const own = programs.find(({ uuid }) => uuid === program.uuid)
        const deck = await findDeck(onPhone, own?.id, DECK)
        expect(deck?.id).not.toBe(idOnPc)
      })
      await test.step('the computer on again', async () => {
        await pc.start(pcEnv)
        await expectRuntime(olderPhone, 'churchPc')
        await expectSecondSlide()
        await pc.stop()
        await expectRuntime(olderPhone, 'browser')
      })
      await api.dispose()
    })

    test('a half-written chat message stays until it is sent, however long, the computer off or on', async () => {
      const input = app.getByTestId('chat-input')
      const isPcOn = () =>
        app.waitForResponse(
          async (answer) =>
            answer.url().endsWith('/check') &&
            (await answer.json().catch(() => null))?.active === true,
          { timeout: 90_000 },
        )
      await expectRuntime(app, 'browser')

      await test.step('written with the computer off, which is then on', async () => {
        await input.fill(`${HALF_WRITTEN} 1`)
        await letPass(app, 10)
        const pcOn = isPcOn()
        await pc.start(pcEnv)
        await pcOn
        await expect(input).toHaveValue(`${HALF_WRITTEN} 1`)
        await input.press('Enter')
        await expectRuntime(app, 'churchPc')
      })
      const api = await pc.adminRequest()
      await expect
        .poll(() => messagesOnPc(api, `${HALF_WRITTEN} 1`), {
          timeout: 60_000,
        })
        .toBe(1)
      await test.step('written on the computer, off for ten minutes', async () => {
        await expect(input).toBeEditable({ timeout: 30_000 })
        await mark(app)
        await input.fill(`${HALF_WRITTEN} 2`)
        await pc.stop()
        const waits = app.getByTestId('church-pc-gone')
        await expect(waits).toBeVisible({ timeout: 60_000 })
        await letPass(app, 10)
        await pc.start(pcEnv)
        await expect(waits).toHaveCount(0, { timeout: 90_000 })
        expect(await isSamePage(app)).toBe(true)
        await expect(input).toHaveValue(`${HALF_WRITTEN} 2`)
        await input.press('Enter')
        await expect
          .poll(() => messagesOnPc(api, `${HALF_WRITTEN} 2`), {
            timeout: 60_000,
          })
          .toBe(1)
      })
      await api.dispose()
      await pc.stop()
      await expectRuntime(app, 'browser')
    })

    test('the internet gone before the songs came: the page says so, and they come by themselves', async ({
      browser,
      baseURL,
    }) => {
      const newApp = await newPhone(browser, baseURL)
      const stuck = newApp.getByTestId('library-stuck')
      try {
        isLibraryCut = true
        await tapAppLink(newApp, readerInvite)
        await expectRuntime(newApp, 'browser')
        for (const page of ['/bible', '/schedules', '/gallery', '/songs']) {
          await newApp.goto(page)
          await expect(stuck).toContainText("Can't sync right now", {
            timeout: 60_000,
          })
          await expect(
            stuck.getByRole('button', { name: 'Try again' }),
          ).toBeVisible()
        }
        isLibraryCut = false
        const songs = newApp
          .getByRole('main')
          .getByRole('heading', { level: 3 })
        await expect(songs.first()).toBeVisible({ timeout: 240_000 })
        await expect(stuck).toHaveCount(0)
        await newApp.goto('/schedules')
        await expect(
          newApp.getByRole('main').getByText(PROGRAM).first(),
        ).toBeVisible({ timeout: 240_000 })
        await newApp.goto('/bible')
        const get = async (path: string) =>
          (await pageApi(newApp, 'GET', path)).json?.data
        await expect
          .poll(() => churchBible(get), { timeout: 120_000 })
          .toEqual(bibleOnPc)
        await expect(
          newApp.getByRole('heading', { name: 'Old Testament' }),
        ).toBeVisible({ timeout: 30_000 })
        await expect(stuck).toHaveCount(0)
      } finally {
        isLibraryCut = false
        await newApp.context().close()
      }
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
