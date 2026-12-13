import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import {
  churchMenuName,
  openChurchMenu,
  showWebAppIn,
} from './helpers/web-sign-in'

/**
 * Sign in with Apple wherever the web app offers Google's: the church
 * menu, joining or starting a church, Settings › Church Hub Cloud and the
 * "no access" page show one button per provider the backend offers, Apple
 * first, both the same size, Apple's black on light and white on dark. An
 * Apple account opens its churches as a Google account does, by its email,
 * a Hide My Email address included; a sign-in asked for without a button
 * (`?signin`) shows the choice instead of leaving for one provider; the
 * church PC's sign-in, made in a browser, leaves that browser signed out.
 * Apple, Google and the bucket are stood in for.
 */

const RUN = Date.now()
const FOUNDER = {
  sub: 'apple:000123.e2e.founder',
  email: 'apple.founder@example.com',
}
const CHURCH = { name: `E2E Apple Church ${RUN}`, city: 'Iași' }
const HIDDEN = {
  sub: '000123.e2e.hidden',
  email: `x${RUN}@privaterelay.appleid.com`,
}

const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
let churchSlug = ''

async function newPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

/** The web app in `theme`: its saved theme, then reloaded. */
async function showTheme(page: Page, theme: 'light' | 'dark') {
  const saved = await pageApi(page, 'POST', '/api/settings/app_settings', {
    key: 'theme',
    value: theme,
  })
  expect(saved.status).toBe(200)
  await page.reload()
  await waitForApp(page)
  await expect(page.locator('html')).toHaveClass(new RegExp(theme))
}

/** The sign-in buttons in `scope`: Apple's and Google's (their test ids). */
const buttons = (scope: Locator | Page, testId: string) => ({
  apple: scope.getByTestId(`${testId}-apple`),
  google: scope.getByTestId(testId),
})

/** Apple first, then Google, both of a size, both on screen. */
async function expectBothAlike(apple: Locator, google: Locator) {
  await expect(apple).toHaveText('Sign in with Apple')
  await expect(google).toHaveText('Sign in with Google')
  const [a, g] = [await apple.boundingBox(), await google.boundingBox()]
  expect(a && g && a.y < g.y).toBe(true)
  expect(a?.width).toBe(g?.width)
  expect(a?.height).toBe(g?.height)
}

/** The address holds no sign-in answer. */
function expectCleanAddress(page: Page) {
  const url = new URL(page.url())
  expect(url.pathname).not.toMatch(/\/login$/)
  expect(`${url.search}${url.hash}`).not.toMatch(/nonce|ticket|signin/)
}

test.describe
  .serial('Sign in with Apple beside Google on the web app', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await apple.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...apple.serviceEnv,
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      const founded = await fetch(`${service.url}/sync/member/churches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mintOwnerTicket(FOUNDER)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...CHURCH,
          country: 'RO',
          userName: 'E2E Elder',
        }),
      })
      expect(founded.status).toBe(201)
      churchSlug = ((await founded.json()) as { slug: string }).slug
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await apple.stop()
      await google.stop()
      await s3.stop()
    })

    for (const scheme of ['light', 'dark'] as const) {
      test(`the church menu offers Apple, then Google, alike (${scheme})`, async ({
        browser,
      }) => {
        const { context, page } = await newPage(browser)
        await page.goto(publicApp.url)
        await waitForApp(page)
        await showWebAppIn(page, 'en')
        await showTheme(page, scheme)

        const panel = await openChurchMenu(page)
        const { apple: appleButton, google: googleButton } = buttons(
          panel,
          'church-menu-sign-in',
        )
        await expectBothAlike(appleButton, googleButton)
        // Apple's own button: black on light, white on dark.
        const [fill, ink] =
          scheme === 'light'
            ? ['rgb(0, 0, 0)', 'rgb(255, 255, 255)']
            : ['rgb(255, 255, 255)', 'rgb(0, 0, 0)']
        await expect(appleButton).toHaveCSS('background-color', fill)
        await expect(appleButton).toHaveCSS('color', ink)
        await context.close()
      })
    }

    test('an Apple account signs in from the menu, and its only church opens', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      apple.account = {
        sub: FOUNDER.sub.replace('apple:', ''),
        email: FOUNDER.email,
      }
      await page.goto(publicApp.url)
      await waitForApp(page)
      const panel = await openChurchMenu(page)
      await panel.getByTestId('church-menu-sign-in-apple').click()

      await expect(churchMenuName(page)).toHaveText(CHURCH.name, {
        timeout: 150_000,
      })
      await waitForApp(page)
      expectCleanAddress(page)
      expect(new URL(page.url()).pathname).toContain(`/${churchSlug}/`)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveText(
        FOUNDER.email,
      )

      // Signed out, Settings › Church Hub Cloud offers both again.
      await menu.getByTestId('church-menu-sign-out').click()
      await expect(menu.getByTestId('church-menu-sign-in-apple')).toBeVisible()
      await page.goto(`${publicApp.url}/${churchSlug}/settings/cloud`)
      await waitForApp(page)
      const cloud = page.getByTestId('church-hub-cloud-web')
      await expect(
        cloud.getByTestId('cloud-details-sign-in-apple'),
      ).toBeVisible()
      await expect(cloud.getByTestId('cloud-details-sign-in')).toBeVisible()
      await context.close()
    })

    test('the church PC’s sign-in made in this browser leaves it signed out: the web app offers the sign-in, and the session renews nothing', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = { sub: 'google-pc-owner', email: FOUNDER.email }
      // As the PC opens it: its own receiver on localhost gets the answer.
      let next = `${service.url}/sync/owner/sign-in?${new URLSearchParams({
        returnUrl: 'http://127.0.0.1:9/api/sync/cloud/owner/callback',
        nonce: `e2e-pc-sign-in-${RUN}`,
      })}`
      while (!next.startsWith('http://127.0.0.1:9/')) {
        const response = await context.request.get(next, { maxRedirects: 0 })
        next = new URL(response.headers().location ?? '', next).toString()
      }
      expect(new URL(next).searchParams.get('ticket')).toMatch(/^cho_/)

      const refreshed = await context.request.post(
        `${service.url}/sync/member/session/refresh`,
        { headers: { Origin: publicApp.url } },
      )
      expect(refreshed.status()).toBe(401)
      await page.goto(publicApp.url)
      await waitForApp(page)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-sign-in')).toBeVisible()
      await expect(menu.getByTestId('church-menu-email')).toHaveCount(0)
      await context.close()
    })

    test('?signin shows the choice instead of leaving for one provider', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await page.goto(`${publicApp.url}/present?signin`)
      const panel = page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible({ timeout: 150_000 })
      const { apple: appleButton, google: googleButton } = buttons(
        panel,
        'church-menu-sign-in',
      )
      await expect(appleButton).toBeVisible()
      await expect(googleButton).toBeVisible()
      expect(new URL(page.url()).origin).toBe(publicApp.url)
      expectCleanAddress(page)
      await context.close()
    })

    test('joining or starting a church, signed out, offers both', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await page.goto(publicApp.url)
      await waitForApp(page)
      await showWebAppIn(page, 'en')
      await page.goto(`${publicApp.url}/present?signin=add`)
      const dialog = page.getByTestId('join-or-start')
      await expect(dialog).toBeVisible({ timeout: 150_000 })
      const { apple: appleButton, google: googleButton } = buttons(
        dialog,
        'join-sign-in-button',
      )
      await expectBothAlike(appleButton, googleButton)
      await context.close()
    })

    test('a Hide My Email account in no church sees its address to give its church', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      apple.account = HIDDEN
      await page.goto(publicApp.url)
      await waitForApp(page)
      await showWebAppIn(page, 'en')
      let panel = await openChurchMenu(page)
      await panel.getByTestId('church-menu-sign-in-apple').click()
      panel = page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible({ timeout: 150_000 })
      await expect(panel.getByTestId('church-menu-email')).toHaveText(
        HIDDEN.email,
      )
      await panel.getByTestId('church-menu-join').click()
      const dialog = page.getByTestId('join-or-start')
      await expect(dialog.getByTestId('join-instructions')).toContainText(
        HIDDEN.email,
      )
      await expect(dialog.getByTestId('join-instructions')).toContainText(
        'Sign-in email (optional)',
      )

      // Its church's page: no access, the address named, and both ways to another account.
      await page.goto(`${publicApp.url}/${churchSlug}/songs`)
      const notice = page.getByTestId('no-access')
      await expect(notice).toBeVisible({ timeout: 150_000 })
      await expect(page.getByTestId('no-access-email')).toHaveText(HIDDEN.email)
      await expect(notice).toContainText('This account isn')
      await page.getByTestId('no-access-other-account').click()
      const { apple: appleButton, google: googleButton } = buttons(
        notice,
        'no-access-sign-in',
      )
      await expectBothAlike(appleButton, googleButton)
      await context.close()
    })
  })
