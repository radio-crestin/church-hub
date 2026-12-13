import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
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
      `${HUB}/en`,
      `${CHURCH}/s/library-1`,
      'https://example.com/biserica-test/songs/1',
      'churchhub://example.com/biserica-test/songs/1',
      'churchhub://hub.radiocrestin.ro//example.com/biserica-test/songs/1',
    ]) {
      await tapAppLink(app, other)
    }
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

  test('a phone not paired yet opens the link once it is', async ({
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneApp(
      browser,
      { openedWith: `${CHURCH}/songs/${songId}` },
      baseURL,
    )
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    await app
      .locator('#api-url')
      .fill(`${baseURL}/api/auth/user/${encodeURIComponent(user.token)}`)
    await app.getByRole('button', { name: 'Test connection' }).click()
    await app.getByRole('button', { name: 'Save and continue' }).click()

    await expect.poll(() => pathOf(app)).toBe(`/songs/${songId}`)
    await expect(app.getByText(songTitle).first()).toBeVisible()
    await phone.close()
  })

  test('a shared song or screen opens without the computer, and leads to the app', async ({
    browser,
    baseURL,
  }) => {
    const { phone, app } = await openPhoneApp(browser, {}, baseURL)
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    await answerAsHub(phone)

    await tapAppLink(app, `${CHURCH}/song/${LINK_ID}`)
    await expect(app.getByTestId('shared-song')).toContainText(
      SHARED_SONG.title,
    )
    expect(pathOf(app)).toBe(
      `/song/${LINK_ID}?s=${encodeURIComponent(HUB_API)}`,
    )

    await app.getByTestId('app-link-exit').click()
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    expect(pathOf(app)).toBe('/')

    // A shared screen's link cut short: the viewer says so, with the way back.
    await tapAppLink(app, `${HUB}/watch#c=short`)
    await expect(app.getByTestId('shared-screen-notice')).toHaveAttribute(
      'data-notice',
      'invalidHint',
    )
    await expect(app.getByTestId('app-link-exit')).toBeVisible()
    expect(pathOf(app)).toBe('/watch')
    await phone.close()
  })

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
