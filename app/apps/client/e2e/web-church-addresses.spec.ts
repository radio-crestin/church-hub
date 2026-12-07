import { devices, expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'

/**
 * The web app runs each church under its address (`/<slug>/…`): opening a
 * church goes there, an address of before (`/songs`) moves there, and the
 * church switcher in the sidebar goes to another of the account's churches
 * without signing in again, the address following, and back at once (the
 * browser keeps each church's device). A church's page offers its devices
 * the app at its address; an app route never passes for a church. Against
 * the self-hosted backend, Google and the bucket stood in for.
 */

const ACCOUNT = { sub: 'google-addr-user', email: 'addresses.user@example.com' }
const RUN = Date.now()
const GRACE = { name: `E2E Grace ${RUN}`, city: 'Arad' }
const HOPE = { name: `E2E Hope ${RUN}`, city: 'Cluj' }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** A church the account founds on the hub (named, so it has an address). */
async function found(church: typeof GRACE): Promise<string> {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket(ACCOUNT)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...church, country: 'RO', userName: 'E2E Elder' }),
  })
  expect(response.status).toBe(201)
  return ((await response.json()) as { slug: string }).slug
}

const pathOf = (page: Page) => new URL(page.url()).pathname

async function switchTo(page: Page, name: string) {
  const menu = page.getByRole('button', { name: /open menu|menu/i })
  if (await menu.first().isVisible()) await menu.first().click()
  await page.getByTestId('church-switcher').click()
  await page
    .getByTestId('church-switcher-item')
    .filter({ hasText: name })
    .click()
}

test.describe
  .serial('Each church at its own address, and switching between them', () => {
    test.setTimeout(300_000)
    let grace = ''
    let hope = ''

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      grace = await found(GRACE)
      hope = await found(HOPE)
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a church opens under its address; switching follows it, and back', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      })
      const page = await context.newPage()
      google.account = ACCOUNT
      await page.goto(`${publicApp.url}/login`)
      await page.getByTestId('web-sign-in').click()
      await page
        .getByTestId('web-sign-in-church')
        .filter({ hasText: GRACE.name })
        .click()
      await waitForApp(page)
      expect(pathOf(page).startsWith(`/${grace}/`)).toBe(true)
      await expect(page.getByTestId('church-switcher-name')).toHaveText(
        GRACE.name,
      )

      // An address of before moves under the church's.
      await page.goto(`${publicApp.url}/songs`)
      await waitForApp(page)
      expect(pathOf(page)).toBe(`/${grace}/songs`)

      // The switcher lists both; going to Hope moves the address there.
      await switchTo(page, HOPE.name)
      await expect(page).toHaveURL(new RegExp(`/${hope}/`))
      await waitForApp(page)
      await expect(page.getByTestId('church-switcher-name')).toHaveText(
        HOPE.name,
      )

      // Back to Grace: its kept device, no new one.
      const devicesBefore = await deviceCount(grace)
      await switchTo(page, GRACE.name)
      await expect(page).toHaveURL(new RegExp(`/${grace}/`))
      await waitForApp(page)
      await expect(page.getByTestId('church-switcher-name')).toHaveText(
        GRACE.name,
      )
      expect(await deviceCount(grace)).toBe(devicesBefore)

      // A kept church's app address opens that church.
      await page.goto(`${publicApp.url}/${hope}/songs`)
      await waitForApp(page)
      await expect(page.getByTestId('church-switcher-name')).toHaveText(
        HOPE.name,
      )

      // Its page offers the app at its address.
      await page.goto(`${publicApp.url}/${grace}`)
      await expect(page.getByTestId('church-open-app')).toHaveAttribute(
        'href',
        `/${grace}/present`,
      )
      await page.getByTestId('church-open-app').click()
      await waitForApp(page)
      await expect(page.getByTestId('church-switcher-name')).toHaveText(
        GRACE.name,
      )
      await context.close()
    })

    test('a visitor at a church’s app address gets its page; app routes never pass for a church', async ({
      browser,
    }) => {
      const context = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/${grace}/songs/12`)
      await expect(page.getByText(GRACE.name).first()).toBeVisible()
      expect(pathOf(page)).toBe(`/${grace}`)

      // The backend refuses an app route as a church's address.
      const response = await fetch(
        `${service.url}/sync/public/churches/song-key`,
      )
      expect(response.status).toBe(404)
      await page.goto(`${publicApp.url}/song-key`)
      await expect(page.getByTestId('church-sign-in')).toHaveCount(0)
      await context.close()
    })
  })

/** The church's live devices, as its founder's ticket lists its churches. */
async function deviceCount(slug: string): Promise<number> {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    headers: { Authorization: `Bearer ${mintOwnerTicket(ACCOUNT)}` },
  })
  const { churches } = (await response.json()) as {
    churches: { slug: string; deviceCount: number }[]
  }
  return churches.find((church) => church.slug === slug)?.deviceCount ?? 0
}
