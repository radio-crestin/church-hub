import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { startSignalingRelay } from './helpers/signaling-relay'
import { signedInUser } from './helpers/signed-in-user'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * "Access from anywhere" is on by default for the page that shows the phone
 * code (CH-352): opening Settings › Phones turns it on while nobody ever
 * chose. Nothing else does it: not the launch, not another page, not someone
 * who may not change users. Turned off by hand, it stays off. Each test has
 * an install of its own, since the choice can't be unmade.
 */

const RELAY_ENV = {
  CHURCH_HUB_SIGNALING_URL: SIGNALING_RELAY_URL,
  // Nothing answers here: a test never reaches the real backend.
  CHURCH_HUB_BACKEND_URL: 'http://127.0.0.1:9',
}

test.describe('Access from anywhere by default', () => {
  test.setTimeout(120_000)
  let server: ExtraServer
  let api: APIRequestContext
  let stopRelay: () => Promise<void>

  test.beforeAll(async () => {
    stopRelay = await startSignalingRelay()
  })
  test.afterAll(() => stopRelay())

  test.beforeEach(async () => {
    server = new ExtraServer()
    await server.start(RELAY_ENV)
    api = await server.adminRequest()
  })
  test.afterEach(async () => {
    await api?.dispose()
    await server.dispose()
  })

  async function setting() {
    const response = await api.get('/api/remote-access')
    expect(response.ok()).toBe(true)
    return (await response.json()).data as {
      enabled: boolean
      chosen: boolean
      secret: string
    }
  }

  /** Whether a phone away from the church finds this computer on the relay. */
  async function reachableFromAnywhere() {
    const { secret } = await setting()
    const check = await fetch(`${SIGNALING_RELAY_URL}/signal/${secret}/check`)
    return ((await check.json()) as { active: boolean }).active
  }

  /** A window of the app on that computer, and what it asked to be changed. */
  async function openApp(browser: Browser) {
    const context = await browser.newContext({
      baseURL: server.baseURL,
      storageState: await api.storageState(),
    })
    const page = await context.newPage()
    await setAppLanguage(page, 'en')
    const changes: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/api/remote-access')) {
        if (request.method() === 'PUT') changes.push(request.postData() ?? '')
      }
    })
    return { page, changes }
  }

  const codeOf = (page: Page) => page.getByTestId('pairing-qr')
  const switchOf = (page: Page) => page.getByTestId('remote-access-switch')

  test('only opening Settings › Phones turns it on; turned off by hand, it stays off after reopening the page and after a restart', async ({
    browser,
  }) => {
    const { page, changes } = await openApp(browser)
    await test.step('not the launch, nor another page, even one offering an invite', async () => {
      await page.goto('/settings/users')
      await expect(page.getByTestId('settings-search')).toBeVisible()
      await page.goto('/present')
      await page.getByTestId('control-room-share-live').click()
      await page.getByTestId('share-kind-access').click()
      await expect(page.getByTestId('access-user-option').first()).toBeVisible()
      expect(await setting()).toMatchObject({ enabled: false, chosen: false })
      expect(changes).toEqual([])
    })

    await test.step('opening Phones turns it on, and the code works from anywhere', async () => {
      await page.goto('/settings/phones')
      await expect(switchOf(page)).toHaveAttribute('aria-checked', 'true')
      await expect(codeOf(page)).toHaveAttribute(
        'data-url',
        /[#&]remote=[\w-]+/,
      )
      expect(await setting()).toMatchObject({ enabled: true, chosen: true })
      await expect.poll(reachableFromAnywhere).toBe(true)
      expect(changes).toEqual(['{"enabled":true}'])
    })

    const staysOff = async () => {
      await page.goto('/settings/phones')
      await expect(codeOf(page)).toBeVisible()
      await expect(switchOf(page)).toBeEnabled()
      await page.waitForLoadState('networkidle')
      await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false')
      await expect(codeOf(page)).not.toHaveAttribute('data-url', /[#&]remote=/)
      expect(await setting()).toMatchObject({ enabled: false, chosen: true })
      expect(changes).toEqual([])
    }
    await test.step('turned off by hand, it stays off', async () => {
      await switchOf(page).click()
      await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false')
      await expect.poll(async () => (await setting()).enabled).toBe(false)
      changes.length = 0
      await staysOff()
    })
    await test.step('and after a restart', async () => {
      await server.stop()
      await server.start(RELAY_ENV)
      await staysOff()
      expect(await reachableFromAnywhere()).toBe(false)
    })
    await page.context().close()
  })

  test('turned off in another window, it stays off in a window that read the setting before', async ({
    browser,
  }) => {
    const { page, changes } = await openApp(browser)
    // This window reads the setting (nobody chose yet) for the Share form…
    await page.goto('/present')
    await page.getByTestId('control-room-share-live').click()
    const read = page.waitForResponse('**/api/remote-access')
    await page.getByTestId('share-kind-access').click()
    await read
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('share-dialog')).toHaveCount(0)
    // …then someone turns it on and off by hand elsewhere.
    for (const enabled of [true, false]) {
      const put = await api.put('/api/remote-access', { data: { enabled } })
      expect(put.ok()).toBe(true)
    }

    // The same window goes to Phones, as a click on the sidebar does.
    await page.locator('a[href="/settings"]').first().click()
    await page.locator('a[href="/settings/phones"]').first().click()
    await expect(codeOf(page)).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(changes).toEqual([])
    expect(await setting()).toMatchObject({ enabled: false, chosen: true })
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false')
    await page.context().close()
  })

  test('someone who may not change users doesn’t turn it on; and when it can’t be turned on, the switch says off and the code still opens the church network', async ({
    browser,
  }) => {
    await test.step('someone who only sees users', async () => {
      const token = await signedInUser(api, server.baseURL, [
        'users.view',
        'songs.view',
        'settings.view',
      ])
      const { page, changes } = await openApp(browser)
      await page
        .context()
        .addCookies([{ name: 'user_auth', value: token, url: server.baseURL }])
      const read = page.waitForResponse('**/api/remote-access')
      await page.goto('/settings/phones')
      expect((await (await read).json()).data.chosen).toBe(false)
      await page.waitForLoadState('networkidle')
      expect(changes).toEqual([])
      expect(await setting()).toMatchObject({ enabled: false, chosen: false })
      await page.context().close()
    })

    await test.step('the computer refuses to turn it on', async () => {
      const { page, changes } = await openApp(browser)
      await page.route('**/api/remote-access', (route) =>
        route.request().method() === 'PUT'
          ? route.fulfill({ status: 500, json: { error: 'disk full' } })
          : route.continue(),
      )
      await page.goto('/settings/phones')
      await expect.poll(() => changes).toEqual(['{"enabled":true}'])
      await page.waitForLoadState('networkidle')
      await expect(switchOf(page)).toBeEnabled()
      await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false')
      await expect(codeOf(page)).toHaveAttribute(
        'data-url',
        /^http:\/\/(?!.*remote=)/,
      )
      // Asked once, not over and over.
      expect(changes).toHaveLength(1)
      await page.context().close()
    })
  })
})
