import { type Browser, expect, type Page, test } from '@playwright/test'

import { findSong, pageApi, waitForApp } from './helpers/web-app'

/**
 * The phone app's first screen (features/phone-start), with no church
 * computer set: what an App Store reviewer or a new user without one
 * sees. "Use without an account" runs the web app's guest server on the
 * phone, its data kept between launches; "Connect to a church computer"
 * is the pairing screen, where the demo church can be tried instead,
 * keeping nothing. Both lead back to the first screen.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const DEMO_SONG = 'Cât de mare ești Isus'

/** The Church Hub app on an iPhone, never paired: Tauri's bridge, answering nothing. */
async function openPhoneApp(browser: Browser) {
  const phone = await browser.newContext({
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
    const library = await pageApi(app, 'GET', '/api/songs/search?q=isus')
    expect((library.json?.data as unknown[]).length).toBeGreaterThan(0)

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

  test('the demo church, from the pairing screen, keeps nothing and leads back to the first screen', async ({
    browser,
  }) => {
    const { phone, app } = await openPhoneApp(browser)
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

    await app
      .getByTestId('phone-demo-bar')
      .getByRole('button', { name: 'Leave the demo' })
      .click()
    await expect(firstScreen(app)).toBeVisible()
    expect(new URL(app.url()).pathname).toBe('/')
    expect(await phoneStorage(app)).toBe(keptBefore)
    await phone.close()
  })
})
