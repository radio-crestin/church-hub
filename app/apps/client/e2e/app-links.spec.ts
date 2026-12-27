import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  ANDROID_UA,
  IPHONE_UA,
  openPhoneApp,
  type PhonePairing,
  tapAppLink,
} from './helpers/paired-phone'

/**
 * The phone app opens the hub's links (https://hub.radiocrestin.ro/…) on
 * the page the web app shows for them (features/app-links): a church's app
 * page without its address, a screen link's screen, a shared song or
 * screen with the web app's own page, which needs no church computer and
 * leads back to the app. The phone's native side hands the link over as
 * the deep-link plugin does: the one it was opened with, or one tapped
 * while it runs (helpers/paired-phone).
 */

const HUB = 'https://hub.radiocrestin.ro'
/** The same pages with the app's own scheme, as the web app's banner opens them. */
const APP_HUB = 'churchhub://hub.radiocrestin.ro'
/** The hub's backend: its sync service and relay (answered here). */
const HUB_API = `${HUB}/api`
const CHURCH = `${HUB}/biserica-test`
const LINK_ID = 'a'.repeat(32)
const CHANNEL = `v2${'A'.repeat(22)}`
const SHARED_SONG = {
  songUuid: 'song-uuid-1',
  title: 'Shared through a link',
  author: null,
  copyright: null,
  keyLine: null,
  slides: [{ label: null, lines: [[{ word: 'Aleluia' }]] }],
  slug: 'biserica-test',
}

/** The hub's backend answers the song's link, and says the screen's share ended. */
async function answerAsHub(phone: BrowserContext) {
  const cors = { 'Access-Control-Allow-Origin': '*' }
  await phone.route(`${HUB_API}/sync/song-links/${LINK_ID}`, (route) =>
    route.fulfill({ headers: cors, json: SHARED_SONG }),
  )
  await phone.route(`${HUB_API}/shared-screens/${CHANNEL}/events`, (route) =>
    route.fulfill({ status: 410, headers: cors, json: { reason: 'revoked' } }),
  )
}

async function createSong(request: APIRequestContext, title: string) {
  const created = await request.post('/api/songs', {
    data: { title, slides: [{ content: 'First slide', sortOrder: 0 }] },
  })
  expect(created.status()).toBe(201)
  return (await created.json()).data.id as number
}

async function createUser(request: APIRequestContext, name: string) {
  const created = await request.post('/api/users', {
    data: { name, permissions: ['songs.view', 'control_room.view'] },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  return { id: data.user.id as number, token: data.token as string }
}

/** On the church Wi-Fi: the computer answers at its own address. */
const pairingOf = (token: string, computer: string): PhonePairing => ({
  token,
  computer,
  pairing: { relay: 'http://127.0.0.1:9', room: 'none' },
})

const pathOf = (app: Page) => {
  const { pathname, search } = new URL(app.url())
  return `${pathname}${search}`
}
/** The page alone: the songs list adds its own query. */
const pageOf = (app: Page) => new URL(app.url()).pathname

/** Marks this load of the app: gone once it reloads. */
const markLoad = (app: Page) =>
  app.evaluate(() => {
    ;(window as unknown as { __sameLoad: boolean }).__sameLoad = true
  })
const isSameLoad = (app: Page) =>
  app.evaluate(
    () => (window as unknown as { __sameLoad?: boolean }).__sameLoad === true,
  )

test.describe('Hub links open in the phone app', () => {
  let songId: number
  let songTitle: string
  let user: { id: number; token: string }

  test.beforeAll(async ({ request }) => {
    songTitle = `App link song ${Date.now()}`
    songId = await createSong(request, songTitle)
    user = await createUser(request, `App link user ${Date.now()}`)
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/users/${user.id}`)
  })

  test('a church page link opens that page, at launch and while the app runs', async ({
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneApp(
      browser,
      {
        pairing: pairingOf(user.token, baseURL as string),
        openedWith: `${CHURCH}/songs/${songId}`,
      },
      baseURL,
    )
    await expect.poll(() => pathOf(app)).toBe(`/songs/${songId}`)
    await expect(app.getByText(songTitle).first()).toBeVisible()

    // Tapped while it runs: the page, in place.
    await markLoad(app)
    await tapAppLink(app, `${CHURCH}/songs`)
    await expect.poll(() => pageOf(app)).toBe('/songs')
    expect(await isSameLoad(app)).toBe(true)

    // The hub's other pages are not the app's: it stays where it is.
    for (const other of [
      `${HUB}/api/listen/room-1`,
      // On the hub, /signal/… is the backend's; the app's test-signal page is the church computer's.
      `${HUB}/signal/${'a'.repeat(24)}`,
      `${CHURCH}/signal/${'a'.repeat(24)}`,
      `${HUB}/en`,
      `${CHURCH}/s/library-1`,
      'https://example.com/biserica-test/songs/1',
      'churchhub://example.com/biserica-test/songs/1',
      'churchhub://hub.radiocrestin.ro//example.com/biserica-test/songs/1',
    ]) {
      await tapAppLink(app, other)
    }
    // Nothing may happen: the time a refused link would take to open its page.
    await app.waitForTimeout(500)
    expect(pageOf(app)).toBe('/songs')

    // The web app's Android banner opens the app with its own scheme.
    await tapAppLink(
      app,
      `churchhub://hub.radiocrestin.ro/biserica-test/songs/${songId}`,
    )
    await expect.poll(() => pathOf(app)).toBe(`/songs/${songId}`)
    expect(await isSameLoad(app)).toBe(true)

    // A screen link: that screen, shown with the phone's own account.
    await tapAppLink(app, `${CHURCH}/screen/1#g=screen-token`)
    await expect.poll(() => pageOf(app)).toBe('/screen/1')
    expect(new URL(app.url()).hash).toBe('')

    // The app loaded anew starts on its own page, not on the last link again.
    await app.evaluate(() => {
      setTimeout(() => window.location.assign('/songs'), 0)
    })
    await app.waitForURL(/\/songs(\?|$)/)
    await app.waitForLoadState('networkidle')
    expect(pageOf(app)).toBe('/songs')
    await phone.close()
  })

  // The closed app tells its page the link it was started with in two ways:
  // Android's deep-link plugin, and the iPhone app itself. The banner's link
  // has the app's own scheme, whose host an older Android WebView can't read.
  for (const [name, userAgent, start] of [
    ['an iPhone', IPHONE_UA, HUB],
    ['an iPhone, from the banner', IPHONE_UA, APP_HUB],
    ['an Android phone', ANDROID_UA, HUB],
    ['an Android phone, from the banner', ANDROID_UA, APP_HUB],
  ]) {
    test(`an invite that starts the closed app opens its page, on ${name}`, async ({
      browser,
      baseURL,
    }) => {
      const { phone, app } = await openPhoneApp(
        browser,
        { openedWith: `${start}/join#c=not-a-church&ck=v1.keys`, userAgent },
        baseURL,
      )
      await expect(app.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'joinFailed.invalid',
      )
      // The chat keys it brought are taken out of the address, for the join.
      expect(new URL(app.url()).hash).toBe('#c=not-a-church')
      await phone.close()
    })
  }

  test('a link leads the phone to Church Hub’s servers only', async ({
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneApp(browser, {}, baseURL)
    await answerAsHub(phone)
    // The phone's own network and the phone itself, or any other site.
    const elsewhere: string[] = []
    for (const other of [
      'http://127.0.0.1:9/**',
      'https://other.e2e.test/**',
    ]) {
      await phone.route(other, (route) => {
        elsewhere.push(route.request().url())
        return route.abort()
      })
    }

    for (const service of ['http://127.0.0.1:9', 'https://other.e2e.test']) {
      await tapAppLink(
        app,
        `${CHURCH}/song/${LINK_ID}?s=${encodeURIComponent(service)}`,
      )
      await expect(app.getByTestId('shared-song')).toContainText(
        SHARED_SONG.title,
      )
    }

    // A shared screen's relay elsewhere: the hub's is asked instead.
    await tapAppLink(
      app,
      `${HUB}/watch#c=${CHANNEL}&r=${encodeURIComponent('http://127.0.0.1:9')}`,
    )
    await expect(app.getByTestId('shared-screen-notice')).toHaveAttribute(
      'data-notice',
      'revokedHint',
    )
    expect(elsewhere).toEqual([])
    await phone.close()
  })
})
