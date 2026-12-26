import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  HUB_DEMO_SONGS,
  LANDING_SONGS,
  routeHubDemoSongs,
} from './helpers/hub-demo-songs'
import { PhoneAppServer } from './helpers/phone-app'
import { routeRadioCrestinBibles } from './helpers/radio-crestin-bibles'
import { pageApi, waitForApp } from './helpers/web-app'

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

/**
 * The Church Hub app on an iPhone, never paired: Tauri's bridge, answering
 * nothing (its calls noted). The hub publishes the demo's songs.
 */
async function openPhoneApp(browser: Browser) {
  const phone = await browser.newContext({
    baseURL: phoneApp.url,
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
    colorScheme: 'dark',
    locale: 'en-US',
  })
  await phone.addInitScript(() => {
    const calls: [string, unknown][] = []
    const invoke = async (command: string, args?: unknown) => {
      calls.push([command, args])
      return null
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
  })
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

test.describe('The phone app with no church computer', () => {
  test.describe.configure({ timeout: 240_000 })

  test.beforeAll(async () => {
    // The phone build takes a while.
    test.setTimeout(300_000)
    await phoneApp.start()
  })

  test.afterAll(() => phoneApp.stop())

  test('the first screen leads to the pairing screen and back, and says to install Church Hub on the church computer, in the phone’s browser', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
    await app.getByTestId('phone-start-connect').click()
    await expect(
      app.getByRole('heading', { name: 'Connect to server' }),
    ).toBeVisible()
    await app.getByTestId('phone-start-back').click()
    await expect(firstScreen(app)).toBeVisible()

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
    await app.getByTestId('phone-menu-button').filter({ visible: true }).click()
    await app.getByTestId('sidebar-link-settings').click()
    await app.getByRole('link', { name: 'Server connection' }).click()
    await expect(app.getByTestId('phone-mode-settings')).toContainText(
      'You’re in the demo church.',
    )
    // A page inside Settings has Back in the menu's place.
    await app.getByTestId('settings-back').click()
    // A page the church computer runs says it needs one.
    await app.getByTestId('phone-menu-button').filter({ visible: true }).click()
    await app.getByTestId('sidebar-link-live_translation').click()
    await expect(app.getByTestId('church-pc-page-state')).toBeVisible()
    await expect(app.getByTestId('page-title')).toHaveText('Live translation')
    await app.getByTestId('phone-menu-button').filter({ visible: true }).click()
    await app.getByTestId('sidebar-link-music').click()
    await expect(app.getByTestId('music-track-row')).toHaveCount(6)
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
})
