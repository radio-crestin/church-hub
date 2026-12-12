import { devices, expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { connectedTo, meshProbe } from './helpers/mesh-probe'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import type { LiveTarget } from '../../server/src/service/live-sync/liveUrl'

/**
 * The web app runs each church under its address (`/<slug>/…`): opening a
 * church goes there, an address of before (`/songs`) moves there, and the
 * church switcher in the sidebar goes to another of the account's churches
 * without signing in again, the address following, and back at once (the
 * browser keeps each church's device). A church's page offers its devices
 * the app at its address; an app route never passes for a church. The live
 * session and the WebRTC mesh follow the church open: switching leaves the
 * old church's and joins the new one's. Against the self-hosted backend,
 * Google and the bucket stood in for.
 */

const ACCOUNT = { sub: 'google-addr-user', email: 'addresses.user@example.com' }
const RUN = Date.now()
const GRACE = { name: `E2E Grace ${RUN}`, city: 'Arad' }
const HOPE = { name: `E2E Hope ${RUN}`, city: 'Cluj' }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** Each founded church's id, by its slug. */
const churchIds = new Map<string, string>()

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
  const { slug, churchId } = (await response.json()) as {
    slug: string
    churchId: string
  }
  churchIds.set(slug, churchId)
  return slug
}

/** Another device of the account's user in the church at `slug`. */
async function deviceOf(slug: string): Promise<LiveTarget> {
  const churchId = churchIds.get(slug) ?? ''
  const response = await fetch(
    `${service.url}/sync/member/churches/${churchId}/devices`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${mintOwnerTicket(ACCOUNT)}` },
    },
  )
  expect(response.status).toBe(201)
  const { token } = (await response.json()) as { token: string }
  return { serviceUrl: service.url, churchId, token }
}

/** The church's live state on the backend, as text. */
async function liveStateOf({ churchId, token }: LiveTarget): Promise<string> {
  const response = await fetch(`${service.url}/live/churches/${churchId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return response.ok ? JSON.stringify(await response.json()) : ''
}

const pathOf = (page: Page) => new URL(page.url()).pathname

/** What the browser keeps: its active church, and the churches it keeps. */
const keptHere = (page: Page) =>
  page.evaluate(() => ({
    active: localStorage.getItem('church-hub-active-church'),
    kept: (
      JSON.parse(
        localStorage.getItem('church-hub-church-bindings') ?? '[]',
      ) as { churchId: string }[]
    ).map((binding) => binding.churchId),
  }))

/** Signs in on /login and opens the church named `name`. */
async function openFromLogin(page: Page, name: string) {
  google.account = ACCOUNT
  await page.goto(`${publicApp.url}/login`)
  await page.getByTestId('web-sign-in').click()
  await page.getByTestId('web-sign-in-church').filter({ hasText: name }).click()
  await waitForApp(page)
}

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

    test('switching churches leaves the old church’s live session and mesh, and joins the new one’s', async ({
      browser,
    }) => {
      const targets = {
        grace: await deviceOf(grace),
        hope: await deviceOf(hope),
      }
      const probes = {
        grace: meshProbe(targets.grace),
        hope: meshProbe(targets.hope),
      }
      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      })
      try {
        const page = await context.newPage()
        google.account = ACCOUNT
        await page.goto(`${publicApp.url}/login`)
        await page.getByTestId('web-sign-in').click()
        await page
          .getByTestId('web-sign-in-church')
          .filter({ hasText: GRACE.name })
          .click()
        await waitForApp(page)
        // Grace open: the browser is in Grace's mesh, not Hope's.
        await connectedTo(probes.grace, 1)
        expect(probes.hope.connected()).toHaveLength(0)

        await switchTo(page, HOPE.name)
        await expect(page).toHaveURL(new RegExp(`/${hope}/`))
        await waitForApp(page)
        await expect
          .poll(() => probes.grace.connected().length, { timeout: 60_000 })
          .toBe(0)
        await connectedTo(probes.hope, 1)

        // Hope's live session: a slide presented now is Hope's, never Grace's.
        const title = `E2E Hope Live ${RUN}`
        const song = await pageApi(page, 'POST', '/api/songs', {
          title,
          slides: [{ content: '<p>Hope verse</p>', sortOrder: 0 }],
        })
        expect(song.status, JSON.stringify(song.json)).toBe(201)
        const songId = (song.json?.data as { id: number }).id
        const shown = await pageApi(
          page,
          'POST',
          '/api/presentation/temporary-song',
          { songId, slideIndex: 0 },
        )
        expect(shown.status).toBe(200)
        await expect
          .poll(() => liveStateOf(targets.hope), { timeout: 30_000 })
          .toContain(title)
        expect(await liveStateOf(targets.grace)).not.toContain(title)
      } finally {
        await probes.grace.stop()
        await probes.hope.stop()
        await context.close()
      }
    })

    test('two tabs: one asking for another church never takes over the first’s, and Leave leaves the tab’s own', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      })
      const first = await context.newPage()
      await openFromLogin(first, GRACE.name)
      // Hope kept here too, then back to Grace.
      await switchTo(first, HOPE.name)
      await expect(first).toHaveURL(new RegExp(`/${hope}/`))
      await waitForApp(first)
      await switchTo(first, GRACE.name)
      await expect(first).toHaveURL(new RegExp(`/${grace}/`))
      await waitForApp(first)

      // A second tab asks for Hope: it opens Hope beside the first's Grace,
      // which it never takes over; the church opened last is the active one.
      const second = await context.newPage()
      await second.goto(`${publicApp.url}/${hope}/songs`)
      await waitForApp(second)
      await expect(second.getByTestId('church-switcher-name')).toHaveText(
        HOPE.name,
      )
      await expect(first.getByTestId('church-switcher-name')).toHaveText(
        GRACE.name,
      )
      expect((await keptHere(first)).active).toBe(churchIds.get(hope))
      await second.close()

      // The first tab leaves its own church, Grace: Hope stays, and opens.
      const leave = /^(Remove from this device|Scoate de pe acest dispozitiv)$/
      await first.getByRole('button', { name: /^(Account|Cont)$/ }).click()
      await first.getByRole('button', { name: leave }).first().click()
      await first
        .locator('dialog[open]')
        .getByRole('button', { name: leave })
        .click()
      await expect(first).toHaveURL(new RegExp(`/${hope}/`))
      await waitForApp(first)
      expect(await keptHere(first)).toEqual({
        active: churchIds.get(hope),
        kept: [churchIds.get(hope)],
      })
      await context.close()
    })

    test('a kept church’s address that is no church’s never goes into the address bar', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      })
      const page = await context.newPage()
      await openFromLogin(page, GRACE.name)
      // As if a sync service a join link named had given that address.
      await page.evaluate(
        ({ churchId }) => {
          const key = 'church-hub-church-bindings'
          const kept = JSON.parse(localStorage.getItem(key) ?? '[]') as {
            churchId: string
          }[]
          localStorage.setItem(
            key,
            JSON.stringify(
              kept.map((binding) =>
                binding.churchId === churchId
                  ? {
                      ...binding,
                      slug: '/evil.example',
                      verifiedAt: Date.now(),
                    }
                  : binding,
              ),
            ),
          )
          localStorage.setItem('church-hub-active-church', churchId)
        },
        { churchId: churchIds.get(grace) ?? '' },
      )
      await page.goto(`${publicApp.url}/present`)
      await waitForApp(page)
      const url = new URL(page.url())
      expect(url.origin).toBe(new URL(publicApp.url).origin)
      expect(url.pathname).toBe('/present')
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
