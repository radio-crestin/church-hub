import {
  type APIRequestContext,
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import { appBaseOf } from './helpers/web-sign-in'

/**
 * On the web app the theme is the device's own, for any account: a new
 * device follows its light or dark appearance until someone picks one, and
 * the pick stays after a reload. A member without settings access may
 * change it too (in the church menu), and the church's theme never moves.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** Runs sync cycles until the PC has published everything it queued. */
async function publishAll(request: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        return status.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

async function churchTheme(request: APIRequestContext) {
  const res = await request.get('/api/settings/app_settings/theme')
  return ((await res.json()).data?.value as string | undefined) ?? null
}

const html = (page: Page) => page.locator('html')

/** The theme picker's labels, in either language the device may show. */
const THEME_LABEL = {
  system: /System default|Ca în sistem/,
  dark: /^(Dark|Întunecată)$/,
} as const

type PaintedWindow = Window & { paintedThemes?: string[] }

/** Records each theme the page shows, from its first frame (an init script). */
function recordPaintedThemes() {
  const painted: string[] = []
  ;(window as PaintedWindow).paintedThemes = painted
  new MutationObserver(() => {
    const classes = document.documentElement?.classList
    const theme = classes?.contains('dark')
      ? 'dark'
      : classes?.contains('light')
        ? 'light'
        : null
    if (theme && painted.at(-1) !== theme) painted.push(theme)
  }).observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  })
}

const paintedThemes = (page: Page) =>
  page.evaluate(() => (window as PaintedWindow).paintedThemes)

async function pickTheme(page: Page, theme: 'light' | 'dark') {
  await page.getByTestId('mobile-tab-more').click()
  await page.getByTestId('church-menu').click()
  await page.getByTestId('device-theme').selectOption(theme)
  await expect(html(page)).toHaveClass(new RegExp(`\\b${theme}\\b`))
}

test.describe
  .serial('The web app’s theme, per device', () => {
    test.setTimeout(180_000)

    let userId = 0
    let joinUrl = ''

    async function memberPhone(
      browser: Browser,
      colorScheme: 'light' | 'dark',
    ) {
      const phone = await browser.newContext({
        ...devices['Pixel 7'],
        colorScheme,
      })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      return { phone, page }
    }

    test.beforeAll(async ({ request }) => {
      // The public app's build and the PC's first upload of its library.
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, { ALLOWED_ORIGINS: publicApp.url })
      await publicApp.start()
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      // A member who may see the songs, and nothing of the settings.
      const user = await request.post('/api/users', {
        data: {
          name: `E2E theme member ${Date.now()}`,
          permissions: ['songs.view'],
        },
      })
      userId = (await user.json()).data.user.id
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E theme phone' },
      })
      expect(minted.status()).toBe(201)
      joinUrl = (await minted.json()).data.joinUrl
      await publishAll(request)
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      try {
        expect((await request.delete('/api/sync/cloud')).ok()).toBe(true)
        if (userId) await request.delete(`/api/users/${userId}`)
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a new device follows its own light or dark appearance', async ({
      browser,
    }) => {
      const { phone, page } = await memberPhone(browser, 'dark')
      try {
        await expect(html(page)).toHaveClass(/\bdark\b/)
        await page.emulateMedia({ colorScheme: 'light' })
        await expect(html(page)).toHaveClass(/\blight\b/)
        await page.emulateMedia({ colorScheme: 'dark' })
        await expect(html(page)).toHaveClass(/\bdark\b/)

        // Back after the device turned light, every frame is light: the
        // last visit's dark never shows first.
        await page.emulateMedia({ colorScheme: 'light' })
        await page.addInitScript(recordPaintedThemes)
        await page.reload()
        await waitForApp(page)
        await expect(html(page)).toHaveClass(/\blight\b/)
        expect(await paintedThemes(page)).toEqual(['light'])
      } finally {
        await phone.close()
      }
    })

    test('a member picks light or dark, and it stays after a reload', async ({
      browser,
      request,
    }) => {
      const before = await churchTheme(request)
      const { phone, page } = await memberPhone(browser, 'dark')
      try {
        await pickTheme(page, 'light')
        await page.reload()
        await waitForApp(page)
        await expect(html(page)).toHaveClass(/\blight\b/)
        // Chosen, it no longer follows the device.
        await page.emulateMedia({ colorScheme: 'dark' })
        await expect(html(page)).toHaveClass(/\blight\b/)

        await pickTheme(page, 'dark')
        await page.emulateMedia({ colorScheme: 'light' })
        await page.reload()
        await waitForApp(page)
        await expect(html(page)).toHaveClass(/\bdark\b/)
      } finally {
        await phone.close()
      }
      expect(await churchTheme(request)).toBe(before)
    })

    test('Settings › Appearance starts on System and changes the theme for good', async ({
      browser,
      request,
    }) => {
      const before = await churchTheme(request)
      const { phone, page } = await memberPhone(browser, 'light')
      try {
        await page.goto(
          `${publicApp.url}${appBaseOf(page)}/settings/appearance`,
        )
        await waitForApp(page)
        const picker = page.getByTestId('theme-preference')
        await expect(picker).toBeEnabled()
        await expect(picker).toHaveText(THEME_LABEL.system)
        await expect(html(page)).toHaveClass(/\blight\b/)

        await picker.click()
        await page
          .locator('[data-testid="theme-preference-option"][data-value="dark"]')
          .getByRole('button')
          .click()
        await expect(html(page)).toHaveClass(/\bdark\b/)

        await page.reload()
        await waitForApp(page)
        await expect(picker).toHaveText(THEME_LABEL.dark)
        await expect(html(page)).toHaveClass(/\bdark\b/)
      } finally {
        await phone.close()
      }
      expect(await churchTheme(request)).toBe(before)
    })
  })
