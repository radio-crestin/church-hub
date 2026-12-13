import {
  type APIRequestContext,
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
const CHURCH = `${HUB}/biserica-test`
/** A sync service of the test's own, answering the song's link. */
const SYNC_SERVICE = 'https://sync.e2e.test'
const LINK_ID = 'a'.repeat(32)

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
    ]) {
      await tapAppLink(app, other)
    }
    await app.waitForTimeout(500)
    expect(pageOf(app)).toBe('/songs')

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
    await phone.route(`${SYNC_SERVICE}/sync/song-links/${LINK_ID}`, (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          songUuid: 'song-uuid-1',
          title: 'Shared through a link',
          author: null,
          copyright: null,
          keyLine: null,
          slides: [{ label: null, lines: [[{ word: 'Aleluia' }]] }],
          slug: 'biserica-test',
        },
      }),
    )

    await tapAppLink(
      app,
      `${CHURCH}/song/${LINK_ID}?s=${encodeURIComponent(SYNC_SERVICE)}`,
    )
    await expect(app.getByTestId('shared-song')).toContainText(
      'Shared through a link',
    )
    expect(pathOf(app)).toBe(
      `/song/${LINK_ID}?s=${encodeURIComponent(SYNC_SERVICE)}`,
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
})
