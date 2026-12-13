import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  cutHubLibrary,
  DEMO_LIBRARY_SONGS,
  routeHubLibrary,
  routeRadioCrestinBibles,
} from './helpers/hub-library'
import { PhoneAppServer } from './helpers/phone-app'
import { findSong, pageApi, WEB_APP_API, waitForApp } from './helpers/web-app'

/**
 * The phone app's first screen (features/phone-start), with no church
 * computer set: what an App Store reviewer or a new user without one
 * sees. "Use without an account" runs the web app's guest server on the
 * phone, its data kept between launches; "Connect to a church computer"
 * is the pairing screen, where the demo church can be tried instead,
 * keeping nothing. Both lead back to the first screen. It runs the phone
 * build (`build:phone`), which ships no lyrics or Bible text: the guest
 * starts empty, the demo reads its songs and Bible from the internet, and
 * the built-in backgrounds are the public web app's on the hub, all
 * intercepted here.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const DEMO_SONG = 'Cât de mare ești Isus'
/** Its title in Church Hub's library, as written there (ş with a cedilla). */
const DEMO_SONG_IN_LIBRARY = DEMO_LIBRARY_SONGS[0].title

const phoneApp = new PhoneAppServer()

/** Where the public web app publishes the built-in media (themeBackgroundsBuild.ts). */
const HUB_ASSETS = 'https://hub.radiocrestin.ro/assets/'
const THEME_BACKGROUNDS = fileURLToPath(
  new URL('../../../tauri/resources/theme-backgrounds/', import.meta.url),
)

/** A file's name as the public build publishes it: its content's hash before its extension. */
function publishedName(name: string): string {
  const source = readFileSync(`${THEME_BACKGROUNDS}${name}`)
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 8)
  return name.replace(/(\.\w+)$/, `-${hash}$1`)
}

interface Template {
  id: number
  bundledKey: string | null
  layouts: Record<string, { background?: { imageUrl?: string } }>
}

/** The Church Hub app on an iPhone, never paired: Tauri's bridge, answering nothing. */
async function openPhoneApp(browser: Browser) {
  const phone = await browser.newContext({
    baseURL: phoneApp.url,
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
  })
  await phone.addInitScript(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { windowLabel: 'main', label: 'main' },
        },
        transformCallback: () => 0,
        unregisterCallback: () => undefined,
        convertFileSrc: (path: string) => path,
        invoke: async () => null,
      },
    })
  })
  const app = await phone.newPage()
  await app.goto('/')
  return { phone, app }
}

const firstScreen = (app: Page) => app.getByTestId('phone-start')

/** What the phone keeps for itself (the demo must leave it as it was). */
const phoneStorage = (app: Page) =>
  app.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))

test.describe('The phone app with no church computer', () => {
  test.describe.configure({ timeout: 240_000 })

  test.beforeAll(async () => {
    // The phone build takes a while.
    test.setTimeout(300_000)
    await phoneApp.start()
  })

  test.afterAll(() => phoneApp.stop())

  test('used without an account, it keeps its data on the phone and leads back to the first screen', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    // The phone in light: its first screen too.
    await app.evaluate(() => localStorage.setItem('church-hub-theme', 'light'))
    await app.reload()
    await expect(firstScreen(app)).toBeVisible()
    await expect(
      app.getByRole('heading', { name: 'How do you want to start?' }),
    ).toBeVisible()

    await app.getByTestId('phone-start-guest').click()
    await waitForApp(app)
    await expect(app.locator('html')).toHaveAttribute(
      'data-app-runtime',
      'guest',
    )
    // It goes on in the first screen's language and theme, not in those a
    // new computer's library starts with (Romanian, dark).
    await expect(app.locator('html')).toHaveClass(/\blight\b/)
    await expect(app.getByTestId('mobile-tab-more')).toHaveText('More')
    // It starts empty: the phone app ships no songs and no Bible.
    expect(
      phoneApp
        .assets()
        .filter((name) => /^default-(songs|bibles)\./.test(name)),
    ).toEqual([])
    const library = await pageApi(app, 'GET', '/api/songs/search?q=isus')
    expect(library.json?.data).toEqual([])
    const bibles = await pageApi(app, 'GET', '/api/bible/translations')
    expect(bibles.json?.data).toEqual([])

    const title = `Phone guest song ${Date.now()}`
    const created = await pageApi(app, 'POST', '/api/songs', {
      title,
      slides: [{ content: '<p>Kept on the phone</p>', sortOrder: 0 }],
    })
    expect(created.status, JSON.stringify(created.json)).toBe(201)

    // The next launch opens straight on it, with what it kept.
    await app.reload()
    await waitForApp(app)
    await expect(firstScreen(app)).toBeHidden()
    expect(await findSong(app, title)).toBeDefined()

    // Settings › Server connection says how the phone is used.
    await app.getByTestId('mobile-tab-more').click()
    await app.getByTestId('sidebar-link-settings').click()
    await app.getByRole('link', { name: 'Server connection' }).click()
    await expect(app.getByTestId('phone-mode-settings')).toContainText(
      'This phone isn’t connected to a church computer.',
    )

    // A page the church computer runs says it needs one.
    await app.getByTestId('mobile-tab-more').click()
    await app.getByTestId('sidebar-link-music').click()
    await expect(app.getByTestId('church-pc-page-state')).toBeVisible()

    // The way back, from the menu: the first screen, the data still there.
    await app.getByTestId('mobile-tab-more').click()
    const row = app.getByTestId('phone-mode-row')
    await expect(row).toContainText('Without an account')
    await row.click()
    await expect(firstScreen(app)).toBeVisible()
    await app.getByTestId('phone-start-guest').click()
    await waitForApp(app)
    expect(await findSong(app, title)).toBeDefined()
    await phone.close()
  })

  test('used without an account, it adds songs from Church Hub’s library on the backend', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await cutHubLibrary(phone)
    await app.getByTestId('phone-start-guest').click()
    await waitForApp(app)

    // "Download songs" is the library on the backend: offline, it says so.
    await app.getByTestId('mobile-tab-songs').click()
    await app.getByRole('button', { name: 'Download songs' }).click()
    const screen = app.getByTestId('church-hub-library')
    await expect(screen).toContainText('The library can’t be reached.')

    await phone.unrouteAll({ behavior: 'ignoreErrors' })
    await routeHubLibrary(phone)
    await screen.getByRole('button', { name: 'Try again' }).click()
    await app.getByTestId('library-search').fill('cat de mare')
    const song = screen.getByTestId('library-song')
    await expect(song).toHaveCount(1)
    await song
      .getByRole('button', { name: `Add: ${DEMO_SONG_IN_LIBRARY}` })
      .click()
    await expect(
      song.getByRole('button', { name: `Added: ${DEMO_SONG_IN_LIBRARY}` }),
    ).toBeDisabled()

    const added = await findSong(app, DEMO_SONG_IN_LIBRARY)
    expect(added).toBeDefined()
    await app.getByTestId('discovery-back').click()
    await expect(app.getByText(DEMO_SONG_IN_LIBRARY).first()).toBeVisible()
    await phone.close()
  })

  test('a phone whose own server fails to start tries again from the first screen', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    // The browser server's code never arrives.
    await phone.route(/browserServer\.worker-[^/]*\.js/, (route) =>
      route.abort(),
    )
    await app.getByTestId('phone-start-guest').click()
    const retry = app
      .getByTestId('startup-card')
      .getByRole('button', { name: 'Try again' })
    await expect(retry).toBeVisible({ timeout: 30_000 })
    await retry.click()
    await expect(firstScreen(app)).toBeVisible()
    await phone.close()
  })

  test('its built-in backgrounds come from the public web app on the hub, and offline a slide goes plain', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    const asked: string[] = []
    let online = true
    // The hub's copy, with the CORS the phone app's server needs to read it.
    await phone.route(`${HUB_ASSETS}**`, (route) => {
      const url = route.request().url()
      asked.push(url)
      if (!online) return route.abort('internetdisconnected')
      const name = url
        .split('/')
        .pop()
        ?.replace(/-[0-9a-f]{8}(\.\w+)$/, '$1')
      return route.fulfill({
        body: readFileSync(`${THEME_BACKGROUNDS}${name}`),
        contentType: 'image/jpeg',
        // no-store: so that offline below is offline (the hub caches for good).
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        },
      })
    })
    await app.getByTestId('phone-start-guest').click()
    await waitForApp(app)

    const templates = (await pageApi(app, 'GET', '/api/slide-templates')).json
      ?.data as Template[]
    const sunrise = templates.find(
      (template) => template.bundledKey === 'photo_mountain_sunrise',
    ) as Template
    const photoUrl = sunrise.layouts.song?.background?.imageUrl ?? ''
    const photoName = decodeURIComponent(photoUrl.split('/').pop() ?? '')
    const photo = await app.evaluate(
      async ({ api, photoUrl }) => {
        const answer = await fetch(`${api}${photoUrl}`)
        return {
          status: answer.status,
          type: answer.headers.get('content-type'),
          bytes: (await answer.arrayBuffer()).byteLength,
        }
      },
      { api: WEB_APP_API, photoUrl },
    )
    expect(photo).toEqual({
      status: 200,
      type: 'image/jpeg',
      bytes: readFileSync(`${THEME_BACKGROUNDS}${photoName}`).length,
    })
    // At the very address the public build publishes it.
    expect(asked).toContain(
      `${HUB_ASSETS}theme-backgrounds/${publishedName(photoName)}`,
    )

    // A slide with that theme draws it in the control room's preview.
    const screen = await pageApi(app, 'POST', '/api/screens', {
      name: `Phone sunrise ${Date.now()}`,
      type: 'primary',
      templateId: sunrise.id,
      isPreviewScreen: true,
    })
    expect(screen.status, JSON.stringify(screen.json)).toBeLessThan(300)
    const song = await pageApi(app, 'POST', '/api/songs', {
      title: `Phone theme song ${Date.now()}`,
      slides: [
        { content: '<p>Glory to God</p>', sortOrder: 0 },
        { content: '<p>In the highest</p>', sortOrder: 1 },
      ],
    })
    const songId = (song.json?.data as { id: number }).id
    const show = (slideIndex: number) =>
      pageApi(app, 'POST', '/api/presentation/temporary-song', {
        songId,
        slideIndex,
      })
    await app.reload()
    await waitForApp(app)
    expect((await show(0)).status).toBe(200)
    const background = app
      .getByTestId('live-preview')
      .getByTestId('screen-background')
    await expect(background.getByTestId('screen-background-image')).toHaveCount(
      1,
      { timeout: 30_000 },
    )

    // Offline: the slide shows on the plain background, asked for once.
    online = false
    await app.reload()
    await waitForApp(app)
    const askedBefore = asked.length
    expect((await show(1)).status).toBe(200)
    await expect(background.getByTestId('media-unavailable')).toBeVisible()
    await expect(background.getByTestId('screen-background-image')).toHaveCount(
      0,
    )
    await app.waitForTimeout(3000)
    expect(asked.length - askedBefore).toBeLessThanOrEqual(2)
    await phone.close()
  })

  test('the demo church, from the pairing screen, reads its songs and Bible from the internet, keeps nothing and leads back to the first screen', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await routeHubLibrary(phone)
    await routeRadioCrestinBibles(phone)
    await app.getByTestId('phone-start-connect').click()
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    await app.getByTestId('phone-start-back').click()
    await expect(firstScreen(app)).toBeVisible()
    const keptBefore = await phoneStorage(app)

    await app.getByTestId('phone-start-connect').click()
    await app.getByTestId('phone-try-demo').click()
    await app.waitForURL(/\/demo\?lang=en&theme=dark$/)
    await waitForApp(app)
    await expect(app.getByTestId('phone-demo-bar')).toContainText(
      'Nothing you change is kept.',
    )
    // It opens on the control room, the demo's song live.
    await expect(app.getByText(DEMO_SONG, { exact: true })).toBeVisible()
    // Its Bible, in its language, is Radio Crestin's, read from GitHub.
    const translations = await pageApi(app, 'GET', '/api/bible/translations')
    expect(translations.json?.data).toEqual([
      expect.objectContaining({ name: 'King James Version' }),
    ])

    await app
      .getByTestId('phone-demo-bar')
      .getByRole('button', { name: 'Leave the demo' })
      .click()
    await expect(firstScreen(app)).toBeVisible()
    expect(new URL(app.url()).pathname).toBe('/')
    expect(await phoneStorage(app)).toBe(keptBefore)
    await phone.close()
  })

  test('the demo says it needs the internet when the phone is offline', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await app.getByTestId('phone-start-connect').click()

    // Offline: the pairing screen says so and stays.
    await phone.setOffline(true)
    await app.getByTestId('phone-try-demo').click()
    await expect(app.getByTestId('phone-demo-note')).toHaveText(
      'The demo needs the internet. Connect this phone, then try again.',
    )
    expect(new URL(app.url()).pathname).toBe('/')

    // The library out of reach once the demo opened: its loading page says so.
    await phone.setOffline(false)
    await cutHubLibrary(phone)
    await app.getByTestId('phone-try-demo').click()
    const card = app.getByTestId('startup-card')
    await expect(card).toContainText('The demo needs the internet', {
      timeout: 60_000,
    })
    await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible()
    await phone.close()
  })
})
