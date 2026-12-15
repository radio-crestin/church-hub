import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  HUB_DEMO_SONGS,
  LANDING_SONGS,
  routeHubDemoSongs,
} from './helpers/hub-demo-songs'
import { PhoneAppServer } from './helpers/phone-app'
import {
  JOHN_3_16,
  ROMANIAN_BIBLE_XML,
  routeRadioCrestinBibles,
} from './helpers/radio-crestin-bibles'
import { pageApi, WEB_APP_API, waitForApp } from './helpers/web-app'

/**
 * The phone app's first screen (features/phone-start), with no church
 * computer set: what an App Store reviewer or a new user without one
 * sees. "Connect to your church computer" is the pairing screen, after
 * which the phone is the usual app. Without one, it tries the demo church,
 * keeping nothing; each leads back to the first screen. It runs the phone
 * build (`build:phone`), which ships no lyrics or Bible text: the demo's
 * songs and built-in backgrounds come from the public web app on the hub,
 * its Bible from GitHub, all intercepted here.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const LIVE_SONG = LANDING_SONGS[0].title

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

interface PhoneOptions {
  /** The hub link the app was opened with. */
  openedWith?: string
  /** The phone's appearance. */
  colorScheme?: 'light' | 'dark'
  /** The phone's language. */
  locale?: string
}

/**
 * The Church Hub app on an iPhone, never paired: Tauri's bridge, answering
 * nothing but the hub link it was opened with, if any. The hub publishes
 * the demo's songs.
 */
async function openPhoneApp(
  browser: Browser,
  { openedWith, colorScheme = 'dark', locale = 'en-US' }: PhoneOptions = {},
) {
  const phone = await browser.newContext({
    baseURL: phoneApp.url,
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
    colorScheme,
    locale,
  })
  await phone.addInitScript((link) => {
    const calls: [string, unknown][] = []
    const invoke = async (command: string, args?: unknown) => {
      calls.push([command, args])
      return command === 'plugin:deep-link|get_current' && link ? [link] : null
    }
    Object.assign(window, {
      __tauriCalls: calls,
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { windowLabel: 'main', label: 'main' },
        },
        transformCallback: () => 0,
        unregisterCallback: () => undefined,
        convertFileSrc: (path: string) => path,
        invoke,
      },
    })
  }, openedWith ?? null)
  const askedForDemoSongs = await routeHubDemoSongs(phone)
  const app = await phone.newPage()
  await app.goto('/')
  return { phone, app, askedForDemoSongs }
}

const firstScreen = (app: Page) => app.getByTestId('phone-start')

/** The demo on Songs (openDemoStartPage): a phone's songs list, its first song live. */
async function expectDemoOnSongs(app: Page) {
  await expect(app.getByTestId('mobile-tab-songs')).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(
    app.getByText(LIVE_SONG, { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible()
}

/** What the phone keeps for itself (the demo must leave it as it was). */
const phoneStorage = (app: Page) =>
  app.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))

/**
 * The preview screen swapped for one in the sunrise theme, and a slide
 * shown on it. Deleting the old screen tells the app to read its screens
 * again, so the control room's preview takes the new one.
 */
async function showSunriseSlide(app: Page, templateId: number) {
  const screens = (await pageApi(app, 'GET', '/api/screens')).json?.data as {
    id: number
    isPreviewScreen: boolean
  }[]
  const previous = screens.find((screen) => screen.isPreviewScreen)
  const screen = await pageApi(app, 'POST', '/api/screens', {
    name: `Phone sunrise ${Date.now()}`,
    type: 'primary',
    templateId,
    isPreviewScreen: true,
  })
  expect(screen.status, JSON.stringify(screen.json)).toBeLessThan(300)
  if (previous) await pageApi(app, 'DELETE', `/api/screens/${previous.id}`)
  const song = await pageApi(app, 'POST', '/api/songs', {
    title: `Phone theme song ${Date.now()}`,
    slides: [{ content: '<p>Glory to God</p>', sortOrder: 0 }],
  })
  const songId = (song.json?.data as { id: number }).id
  const shown = await pageApi(app, 'POST', '/api/presentation/temporary-song', {
    songId,
    slideIndex: 0,
  })
  expect(shown.status).toBe(200)
}

test.describe('The phone app with no church computer', () => {
  test.describe.configure({ timeout: 240_000 })

  test.beforeAll(async () => {
    // The phone build takes a while.
    test.setTimeout(300_000)
    await phoneApp.start()
  })

  test.afterAll(() => phoneApp.stop())

  test('the pairing screen leads back to the first screen', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await app.getByTestId('phone-start-connect').click()
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    await app.getByTestId('phone-start-back').click()
    await expect(firstScreen(app)).toBeVisible()
    await phone.close()
  })

  test('the first screen says to install Church Hub on the church computer, with its address, which opens in the phone’s browser', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    // The app's global API (withGlobalTauri), as the phone's webview has it.
    await app.evaluate(() => {
      const internals = (
        window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (command: string, args: unknown) => Promise<unknown>
          }
        }
      ).__TAURI_INTERNALS__
      Object.assign(window, {
        __TAURI__: {
          opener: {
            openUrl: (url: string) =>
              internals.invoke('plugin:opener|open_url', { url }),
          },
        },
      })
    })
    const note = app.getByTestId('phone-start-install')
    await expect(note).toContainText(
      'No Church Hub on the church computer yet? Install it there first, so your phone can control it. It’s free for macOS, Windows, and Linux:',
    )
    const link = note.getByRole('link', { name: 'hub.radiocrestin.ro' })
    await expect(link).toHaveAttribute('href', 'https://hub.radiocrestin.ro/')
    await link.click()
    await expect
      .poll(() =>
        app.evaluate(() =>
          (
            window as unknown as { __tauriCalls: [string, unknown][] }
          ).__tauriCalls.filter(([command]) => command.includes('open')),
        ),
      )
      .toEqual([
        ['plugin:opener|open_url', { url: 'https://hub.radiocrestin.ro/' }],
      ])
    // Not inside the app: the first screen stays, and no page opened beside it.
    await expect(firstScreen(app)).toBeVisible()
    expect(new URL(app.url()).pathname).toBe('/')
    expect(phone.pages()).toHaveLength(1)
    await phone.close()

    const romanian = await openPhoneApp(browser, { locale: 'ro-RO' })
    await expect(romanian.app.getByTestId('phone-start-install')).toContainText(
      'Nu ai încă Church Hub pe calculatorul bisericii? Instalează-l mai întâi acolo, ca să-l poți folosi din telefon. E gratuit, pentru macOS, Windows și Linux:hub.radiocrestin.ro',
    )
    await romanian.phone.close()
  })

  test('the demo’s built-in backgrounds come from the public web app on the hub, and offline a slide goes plain', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await routeRadioCrestinBibles(phone)
    const asked: string[] = []
    let online = true
    // The hub's copy, with the CORS the phone app's server needs to read it.
    await phone.route(`${HUB_ASSETS}*-backgrounds/**`, (route) => {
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
    await app.getByTestId('phone-try-demo').click()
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

    // A slide with that theme draws it in the control room's preview. A
    // reload starts a fresh demo (on Songs), so each part opens the control
    // room and sets its slide up again.
    const background = app
      .getByTestId('live-preview')
      .getByTestId('screen-background')
    await app.getByTestId('mobile-tab-present').click()
    await showSunriseSlide(app, sunrise.id)
    await expect(background.getByTestId('screen-background-image')).toHaveCount(
      1,
      { timeout: 30_000 },
    )

    // Offline: the slide shows on the plain background, asked for once.
    online = false
    await app.reload()
    await waitForApp(app)
    await app.getByTestId('mobile-tab-present').click()
    const askedBefore = asked.length
    await showSunriseSlide(app, sunrise.id)
    await expect(background.getByTestId('media-unavailable')).toBeVisible()
    await expect(background.getByTestId('screen-background-image')).toHaveCount(
      0,
    )
    await app.waitForTimeout(3000)
    expect(asked.length - askedBefore).toBeLessThanOrEqual(2)
    await phone.close()
  })

  test('the demo church opens on the landing page’s songs, read from the public web app on the hub, keeps nothing and leads back', async ({
    browser,
  }) => {
    const { phone, app, askedForDemoSongs } = await openPhoneApp(browser)
    await routeRadioCrestinBibles(phone)
    // The phone app ships no songs and no Bible.
    expect(
      phoneApp
        .assets()
        .filter((name) => /^(default-(songs|bibles)\.|demo-songs$)/.test(name)),
    ).toEqual([])
    const keptBefore = await phoneStorage(app)

    await app.getByTestId('phone-try-demo').click()
    await app.waitForURL(/\/demo\?lang=en&theme=dark$/)
    await waitForApp(app)
    await expect(app.getByTestId('phone-demo-bar')).toContainText(
      'Changes won’t be saved.',
    )
    // It opens on Songs, the landing page's first song live, all of them
    // bookmarked, each in its key, as the web demo does.
    await expectDemoOnSongs(app)
    const bookmarks = (await pageApi(app, 'GET', '/api/song-bookmarks')).json
      ?.data as { songTitle: string; songKeyLine: string }[]
    expect(
      bookmarks.map(({ songTitle, songKeyLine }) => ({
        title: songTitle,
        keyLine: songKeyLine,
      })),
    ).toEqual(LANDING_SONGS)

    // The phone's Back moves between the demo's pages, and leaves it only
    // from its first page.
    await app.getByTestId('mobile-tab-bible').click()
    await expect(app.getByTestId('mobile-tab-bible')).toHaveAttribute(
      'aria-current',
      'page',
    )
    await app.goBack()
    await expectDemoOnSongs(app)
    expect(new URL(app.url()).pathname).toBe('/demo')
    // Its songs read once, at the very address the public build publishes
    // them; no projector window (the desktop app's) opened beside it.
    expect(askedForDemoSongs).toEqual([HUB_DEMO_SONGS])
    expect(phone.pages()).toHaveLength(1)
    await app.goBack()
    await expect(firstScreen(app)).toBeVisible()
    await app.goForward()
    await waitForApp(app)
    // Its Bible, in its language, is Radio Crestin's, read from GitHub.
    const translations = await pageApi(app, 'GET', '/api/bible/translations')
    expect(translations.json?.data).toEqual([
      expect.objectContaining({ name: 'King James Version' }),
    ])

    // Settings › Server connection says it's the demo.
    await app.getByTestId('mobile-tab-more').click()
    await app.getByTestId('sidebar-link-settings').click()
    await app.getByRole('link', { name: 'Server connection' }).click()
    await expect(app.getByTestId('phone-mode-settings')).toContainText(
      'You’re in the demo church.',
    )
    // A page the church computer runs says it needs one; music plays on
    // the demo's stand-in (demo-music-livestream.spec.ts).
    await app.getByTestId('mobile-tab-more').click()
    await app.getByTestId('sidebar-link-live_translation').click()
    await expect(app.getByTestId('church-pc-page-state')).toBeVisible()
    await app.getByTestId('mobile-tab-more').click()
    await app.getByTestId('sidebar-link-music').click()
    await expect(app.getByTestId('music-track-row')).toHaveCount(3)
    // The church computer's song sources aren't in the demo.
    await app.getByTestId('mobile-tab-songs').click()
    await expect(
      app.getByRole('button', { name: 'Download songs' }),
    ).toHaveCount(0)

    await app
      .getByTestId('phone-demo-bar')
      .getByRole('button', { name: 'Leave the demo' })
      .click()
    await expect(firstScreen(app)).toBeVisible()
    expect(new URL(app.url()).pathname).toBe('/')
    expect(await phoneStorage(app)).toBe(keptBefore)
    // One first screen: the phone's Back from it leaves the app.
    await app.goBack()
    expect(app.url()).toBe('about:blank')
    await phone.close()
  })

  test('opened by a hub link, the demo still starts on its own first page', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser, {
      openedWith: 'https://hub.radiocrestin.ro/some-church/bible',
    })
    await routeRadioCrestinBibles(phone)
    await expect(firstScreen(app)).toBeVisible()

    await app.getByTestId('phone-try-demo').click()
    await app.waitForURL(/\/demo\?lang=en&theme=dark$/)
    await waitForApp(app)
    // Songs, the first song live: not the link's Bible page.
    await expectDemoOnSongs(app)
    expect(new URL(app.url()).pathname).toBe('/demo')
    await phone.close()
  })

  test('the demo opens on Songs whatever the phone would reopen, stays where it is taken, and opens on Songs each time it is tried', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await routeRadioCrestinBibles(phone)
    await expect(firstScreen(app)).toBeVisible()
    // The phone's own: another page to reopen, a kiosk start page.
    await app.evaluate(() => {
      localStorage.setItem(
        'church-hub-last-visited',
        JSON.stringify({ bible: { translationId: 1, bookId: 43, chapter: 3 } }),
      )
      localStorage.setItem(
        'church-hub-kiosk-settings',
        JSON.stringify({
          enabled: true,
          startupPage: { type: 'route', path: '/bible' },
        }),
      )
    })

    await app.getByTestId('phone-try-demo').click()
    await waitForApp(app)
    await expectDemoOnSongs(app)

    // Taken elsewhere, it stays there.
    await app.getByTestId('mobile-tab-bible').click()
    await expect(app.getByTestId('mobile-tab-bible')).toHaveAttribute(
      'aria-current',
      'page',
    )
    await app.waitForTimeout(2000)
    await expect(app.getByTestId('mobile-tab-bible')).toHaveAttribute(
      'aria-current',
      'page',
    )

    // Left and tried again: Songs, not the page it was left on.
    await app
      .getByTestId('phone-demo-bar')
      .getByRole('button', { name: 'Leave the demo' })
      .click()
    await expect(firstScreen(app)).toBeVisible()
    await app.getByTestId('phone-try-demo').click()
    await waitForApp(app)
    await expectDemoOnSongs(app)
    await phone.close()
  })

  test('the demo says it needs the internet offline, on the first screen and on its loading page, with a way back', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    // Its own files loaded first (a real phone has them on board).
    await expect(firstScreen(app)).toContainText('Try the demo')

    // Offline: the first screen says so and stays.
    await phone.setOffline(true)
    await app.getByTestId('phone-try-demo').click()
    await expect(app.getByTestId('phone-demo-note')).toHaveText(
      'Connect your phone to the internet to try the demo.',
    )
    expect(new URL(app.url()).pathname).toBe('/')

    // The connection lost while the demo starts: its loading page says so.
    await phone.setOffline(false)
    let songsAsked: () => void = () => {}
    const asked = new Promise<void>((resolve) => {
      songsAsked = resolve
    })
    let goOffline: () => void = () => {}
    const offline = new Promise<void>((resolve) => {
      goOffline = resolve
    })
    await phone.route(HUB_DEMO_SONGS, async (route) => {
      songsAsked()
      await offline
      await route.abort('internetdisconnected')
    })
    await app.getByTestId('phone-try-demo').click()
    await asked
    await phone.setOffline(true)
    goOffline()
    const card = app.getByTestId('startup-card')
    await expect(card).toContainText(
      'Connect to the internet to try the demo',
      { timeout: 60_000 },
    )
    await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible()
    // iOS has no Back: the loading page leads to the first screen.
    await phone.setOffline(false)
    await card.getByRole('button', { name: 'Back to start' }).click()
    await expect(firstScreen(app)).toBeVisible()
    await app.goBack()
    expect(app.url()).toBe('about:blank')
    await phone.close()
  })

  test('a demo whose songs are gone from the hub says it couldn’t start, not that it needs the internet, and leads back', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await routeHubDemoSongs(phone, { missing: true })
    await app.getByTestId('phone-try-demo').click()
    const card = app.getByTestId('startup-card')
    await expect(card).toContainText('The demo couldn’t start', {
      timeout: 60_000,
    })
    await expect(card).toContainText('404')
    await expect(card).not.toContainText(
      'Connect to the internet to try the demo',
    )
    await card.getByRole('button', { name: 'Back to start' }).click()
    await expect(firstScreen(app)).toBeVisible()
    await phone.close()
  })

  test('in Romanian, the demo’s Bible names the books in Romanian and writes ș ț', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser, { locale: 'ro-RO' })
    // Radio Crestin's Cornilescu 1928: no book names, cedilla letters.
    await routeRadioCrestinBibles(phone, ROMANIAN_BIBLE_XML)

    await app.getByTestId('phone-try-demo').click()
    await app.waitForURL(/\/demo\?lang=ro&theme=dark$/)
    await waitForApp(app)
    const found = await pageApi(app, 'GET', '/api/bible/search?q=Ioan%203%3A16')
    // "Ioan 3:16" finds the verse, under its Romanian name (a slide's label).
    const search = found.json?.data as { type: string; results: unknown[] }
    expect(search.type).toBe('reference')
    expect(search.results).toContainEqual(
      expect.objectContaining({
        bookName: 'Ioan',
        chapter: 3,
        verse: 16,
        text: JOHN_3_16,
      }),
    )
    await phone.close()
  })

  test('until a theme is chosen, the first screen takes the phone’s appearance and follows it', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser, { colorScheme: 'light' })
    const root = app.locator('html')
    await expect(firstScreen(app)).toBeVisible()
    await expect(root).toHaveClass(/\blight\b/)
    await app.emulateMedia({ colorScheme: 'dark' })
    await expect(root).toHaveClass(/\bdark\b/)
    await expect(root).not.toHaveClass(/\blight\b/)
    await app.emulateMedia({ colorScheme: 'light' })
    await expect(root).toHaveClass(/\blight\b/)

    // A theme chosen (the app's own, once it ran on a church computer) stays.
    await app.evaluate(() => localStorage.setItem('church-hub-theme', 'dark'))
    await app.reload()
    await expect(firstScreen(app)).toBeVisible()
    await expect(root).toHaveClass(/\bdark\b/)
    await app.emulateMedia({ colorScheme: 'dark' })
    await app.emulateMedia({ colorScheme: 'light' })
    await expect(root).toHaveClass(/\bdark\b/)
    await phone.close()

    const dark = await openPhoneApp(browser, { colorScheme: 'dark' })
    await expect(firstScreen(dark.app)).toBeVisible()
    await expect(dark.app.locator('html')).toHaveClass(/\bdark\b/)
    await dark.phone.close()
  })
})
