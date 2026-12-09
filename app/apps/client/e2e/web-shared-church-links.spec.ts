import { type Browser, expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import {
  churchMenuName,
  openFromChurchMenu,
  signInOnWeb,
} from './helpers/web-sign-in'

/**
 * The address picks the church: a link to a page of a church
 * (`/<slug>/songs/12`) opens that church, whatever church the browser has
 * open. Its users get the page, even on a browser that never opened the
 * church; anyone signed out is asked to sign in and lands on it; anyone
 * else is told they have no access, and nothing of the church loads.
 * Switching church keeps the page, links the app copies are under the
 * church's address, and the sidebar's mark leads to the site's home page.
 */

const RUN = Date.now()
const MEMBER = { sub: 'google-sl-member', email: 'sl.member@example.com' }
const OTHER = { sub: 'google-sl-other', email: 'sl.other@example.com' }
const GRACE = `E2E Grace ${RUN}`
const HOPE = `E2E Hope ${RUN}`
const OTHERS = `E2E Others ${RUN}`
const NO_ACCESS = /You don’t have access to|Nu ai acces la/

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
const churches = new Map<string, { slug: string; churchId: string }>()

async function found(account: typeof MEMBER, name: string) {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket(account)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      city: 'Oradea',
      country: 'RO',
      userName: 'E2E Elder',
    }),
  })
  expect(response.status).toBe(201)
  churches.set(name, (await response.json()) as never)
}

const slugOf = (name: string) => churches.get(name)?.slug ?? '-'
const pathOf = (page: Page) => new URL(page.url()).pathname

async function newPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

test.describe
  .serial('A link to a church’s page opens that church, by the account', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      await found(MEMBER, GRACE)
      await found(MEMBER, HOPE)
      await found(OTHER, OTHERS)
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a member opens a shared page of another of their churches, never opened here', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = MEMBER
      await signInOnWeb(page, publicApp.url)
      await openFromChurchMenu(page, GRACE)

      // The sidebar's mark is a link to the site's home page.
      const home = page.getByTestId('sidebar-home-link')
      await expect(home).toHaveAttribute('href', '/')
      await expect(home).toHaveAccessibleName(
        /^(Church Hub home page|Pagina principală Church Hub)$/,
      )

      // A song of Hope's, shared: this browser kept only Grace, so it joins
      // Hope as the account's user and opens that address. (Song ids are
      // each database's own: this new one has no song 12, and says so.)
      const unknown = `/${slugOf(HOPE)}/songs/12`
      await page.goto(`${publicApp.url}${unknown}`)
      await page.waitForURL((url) => url.pathname === unknown, {
        timeout: 150_000,
      })
      await expect(churchMenuName(page)).toHaveText(HOPE, { timeout: 150_000 })
      await waitForApp(page)

      // A song Hope has here, shared while Grace is open: it opens on it.
      const made = await pageApi(page, 'POST', '/api/songs', {
        title: `E2E Shared Song ${RUN}`,
        slides: [{ content: '<p>Har și pace</p>', sortOrder: 0 }],
      })
      expect(made.status, JSON.stringify(made.json)).toBe(201)
      const song = `/${slugOf(HOPE)}/songs/${(made.json?.data as { id: number }).id}`
      await openFromChurchMenu(page, GRACE)
      await page.goto(`${publicApp.url}${song}`)
      await expect(churchMenuName(page)).toHaveText(HOPE, { timeout: 150_000 })
      await expect(page.getByText('Har și pace').first()).toBeVisible({
        timeout: 60_000,
      })
      // (Its address then names it by uuid, the same on every device.)
      expect(pathOf(page)).toMatch(
        new RegExp(`^/${slugOf(HOPE)}/songs/[0-9a-f-]{32,36}$`),
      )
      await context.close()
    })

    test('signed out, the app asks to sign in, then lands on the shared page', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = MEMBER
      const shared = `/${slugOf(GRACE)}/settings/screens`
      await page.goto(`${publicApp.url}${shared}`)

      // The app shell, its church menu open on signing in for Grace.
      const panel = page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible({ timeout: 150_000 })
      await expect(
        panel.getByTestId('church-menu-sign-in-block'),
      ).toContainText(GRACE)
      await panel.getByTestId('church-menu-sign-in').click()

      // Back from Google: Grace, on that page; nothing of the sign-in in the address.
      await expect(churchMenuName(page)).toHaveText(GRACE, { timeout: 150_000 })
      await waitForApp(page)
      expect(pathOf(page)).toBe(shared)
      expect(new URL(page.url()).hash).toBe('')
      await context.close()
    })

    test('another church’s user gets “no access”, and nothing of the church', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = OTHER
      await signInOnWeb(page, publicApp.url)
      await expect(churchMenuName(page)).toHaveText(OTHERS, {
        timeout: 150_000,
      })
      const devices: number[] = []
      page.on('response', (response) => {
        if (/\/sync\/member\/churches\/[^/]+\/devices/.test(response.url())) {
          devices.push(response.status())
        }
      })

      // Holding Others' session, Hope's address: no access, no app, no data.
      await page.goto(`${publicApp.url}/${slugOf(HOPE)}/songs`)
      const notice = page.getByTestId('no-access')
      await expect(notice).toBeVisible({ timeout: 150_000 })
      await expect(notice).toContainText(NO_ACCESS)
      await expect(notice).toContainText(HOPE)
      await expect(page.getByTestId('no-access-email')).toHaveText(OTHER.email)
      await expect(page.getByTestId('no-access-other-account')).toBeVisible()
      await expect(page.getByTestId('church-menu')).toHaveCount(0)
      expect(devices).toEqual([])
      expect(pathOf(page)).toBe(`/${slugOf(HOPE)}/songs`)

      // The backend gives Hope's devices to Hope's users only.
      const refused = await fetch(
        `${service.url}/sync/member/churches/${churches.get(HOPE)?.churchId}/devices`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mintOwnerTicket(OTHER)}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: 'E2E browser' }),
        },
      )
      expect(refused.status).toBe(403)

      // Back on its own church's address, its own church opens.
      await page.goto(`${publicApp.url}/${slugOf(OTHERS)}/songs`)
      await expect(churchMenuName(page)).toHaveText(OTHERS, {
        timeout: 150_000,
      })
      await context.close()
    })

    test('switching church keeps the page; copied links are under the church’s address', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      google.account = MEMBER
      await signInOnWeb(page, publicApp.url)
      await openFromChurchMenu(page, GRACE)

      await page.goto(`${publicApp.url}/${slugOf(GRACE)}/settings/screens`)
      await waitForApp(page)
      await openFromChurchMenu(page, HOPE)
      expect(pathOf(page)).toBe(`/${slugOf(HOPE)}/settings/screens`)

      const card = page.getByTestId('screen-card').first()
      await card.getByTestId('screen-actions-menu').click()
      await page.getByTestId('screen-copy-url').click()
      const copied = await page.evaluate(() => navigator.clipboard.readText())
      expect(new URL(copied).pathname).toMatch(
        new RegExp(`^/${slugOf(HOPE)}/screen/\\d+$`),
      )
      await context.close()
    })
  })
