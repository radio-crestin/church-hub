import { type Browser, expect, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { FakeTelnyx } from './helpers/fake-telnyx'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import {
  churchMenuName,
  openChurchMenu,
  showWebAppIn,
} from './helpers/web-sign-in'

/**
 * Signing in on the web app with a code sent by email: with Telnyx set up
 * on the backend, the church menu offers "Sign in with email" beside
 * Google; it opens the backend's code page, and the code brings the
 * person back signed in, their only church open, the sign-in kept by the
 * backend (its session cookie) until they sign out. Google, Telnyx and
 * the bucket are stood in for.
 */

const RUN = Date.now()
const FOUNDER = {
  sub: `email:code.web.${RUN}@example.com`,
  email: `code.web.${RUN}@example.com`,
}
const CHURCH = { name: `E2E Email Church ${RUN}`, city: 'Iași' }

const s3 = new FakeS3()
const google = new FakeGoogle()
const telnyx = new FakeTelnyx()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function newPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

test.describe
  .serial('Sign in with email on the web app', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await telnyx.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...telnyx.serviceEnv,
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
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await telnyx.stop()
      await s3.stop()
    })

    test('a code signs in from the menu, the only church opens, and the sign-in is kept until signing out', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await page.goto(publicApp.url)
      await waitForApp(page)
      await showWebAppIn(page, 'en')
      const panel = await openChurchMenu(page)
      await expect(panel.getByTestId('church-menu-sign-in-email')).toHaveText(
        'Sign in with email',
      )
      await panel.getByTestId('church-menu-sign-in-email').click()

      await page.waitForURL(/\/sync\/auth\/email\?flow=/)
      await page.getByLabel('Email').fill(FOUNDER.email)
      await page.getByRole('button', { name: 'Email me a code' }).click()
      await expect(page.getByTestId('email-code-form')).toBeVisible()
      await page.getByLabel('Code').fill(telnyx.codeFor(FOUNDER.email))
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()

      await expect(churchMenuName(page)).toHaveText(CHURCH.name, {
        timeout: 150_000,
      })
      await waitForApp(page)
      // The next visit: still signed in, by the backend's session alone.
      await page.reload()
      await waitForApp(page)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveText(
        FOUNDER.email,
      )

      await menu.getByTestId('church-menu-sign-out').click()
      await expect(menu.getByTestId('church-menu-sign-in-email')).toBeVisible()
      const refreshed = await page.request.post(
        `${service.url}/sync/member/session/refresh`,
        { headers: { Origin: publicApp.url } },
      )
      expect(refreshed.status()).toBe(401)
      await context.close()
    })
  })
