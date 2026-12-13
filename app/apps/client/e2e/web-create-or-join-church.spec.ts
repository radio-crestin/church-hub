import {
  type APIRequestContext,
  type Browser,
  devices,
  expect,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { forgetPulledSuperAdmins } from './helpers/forget-pulled-super-admins'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import { openChurchMenu, showWebAppIn } from './helpers/web-sign-in'

/**
 * Someone signed in on the web app who is in no church: they start one,
 * which runs in the browser like the app and syncs to Church Hub Cloud,
 * owned by their Google account, so the church's PC signs in with that
 * account and takes it over; or they find their church and get told what
 * to ask its administrator, and "Check again" opens it once they're added.
 * Against the self-hosted backend, Google and the bucket stood in for.
 */

const FOUNDER = { sub: 'google-web-founder', email: 'web.founder@example.com' }
const MEMBER = { sub: 'google-web-member', email: 'web.member@example.com' }
const RUN = Date.now()
const CHURCH = { name: `E2E Grace ${RUN}`, city: 'Arad' }
const SONG = `E2E Web Hymn ${RUN}`
const SLOW = { timeout: 90_000, intervals: [500, 1000, 2000] }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function signedInOnWeb(browser: Browser, account: typeof FOUNDER) {
  google.account = account
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: publicApp.url,
  })
  const page = await context.newPage()
  // Signed in to join or start a church: back in the app, on that.
  await page.goto(`${publicApp.url}/present?signin=add`)
  await expect(page.getByTestId('join-or-start')).toBeVisible({
    timeout: 150_000,
  })
  await waitForApp(page)
  // In English (a guest's app is in Romanian), then from the church menu.
  await showWebAppIn(page, 'en')
  const menu = await openChurchMenu(page)
  await menu.getByTestId('church-menu-join').click()
  await expect(page.getByTestId('join-instructions')).toContainText(
    account.email,
  )
  return { context, page }
}

/** Runs the PC's sync cycles until it has nothing left to send. */
async function syncPc(request: APIRequestContext) {
  await expect
    .poll(async () => {
      await request.post('/api/sync/now')
      const status = (await (await request.get('/api/sync/status')).json()).data
      return status.lastError === null && status.pendingCount === 0
    }, SLOW)
    .toBe(true)
}

test.describe
  .serial('Starting or joining a church on the web app', () => {
    test.setTimeout(240_000)
    let churchId = ''
    let memberUserId: number | null = null

    test.beforeAll(async ({ request }) => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
      // A leftover church from another spec would be in the way.
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
    })

    test.afterAll(async ({ request }) => {
      try {
        if (memberUserId) await request.delete(`/api/users/${memberUserId}`)
        await request.delete('/api/sync/cloud')
        await request.post('/api/sync/cloud/owner/sign-out')
        forgetPulledSuperAdmins('E2E Founder')
      } finally {
        await publicApp.stop()
        await service.dispose()
        await google.stop()
        await s3.stop()
      }
    })

    test('someone in no church starts one: it runs here like the app and syncs to the cloud', async ({
      browser,
    }) => {
      const { context, page } = await signedInOnWeb(browser, FOUNDER)
      await page.getByTestId('no-church-tab-found').click()
      await page.getByTestId('church-profile-name').fill(CHURCH.name)
      await page.getByTestId('church-profile-city').fill(CHURCH.city)
      await page.getByTestId('found-church-user').fill('E2E Founder')
      await page.getByTestId('found-church-submit').click()
      await expect(page.getByTestId('church-menu-name')).toHaveText(
        CHURCH.name,
        { timeout: 150_000 },
      )
      await waitForApp(page)
      // An app page (the control room, or the first one its user may see), never `/`: the landing page on the hub.
      expect(new URL(page.url()).pathname).not.toBe('/')

      // Its administrator, with every permission.
      const me = await pageApi(page, 'GET', '/api/auth/me')
      const user = (
        me.json as { data: { name: string; permissions: string[] } }
      ).data
      expect(user.name).toBe('E2E Founder')
      expect(user.permissions).toEqual(
        expect.arrayContaining(['songs.create', 'users.edit', 'programs.edit']),
      )

      // Owned by the founder's account, and listed as theirs on the web.
      const listed = await fetch(`${service.url}/sync/member/churches`, {
        headers: { Authorization: `Bearer ${mintOwnerTicket(FOUNDER)}` },
      })
      const { churches } = (await listed.json()) as {
        churches: { churchId: string; name: string; slug: string }[]
      }
      expect(churches).toEqual([
        expect.objectContaining({
          name: CHURCH.name,
          slug: expect.any(String),
        }),
      ])
      churchId = churches[0].churchId

      // A song made here goes up to the church (the PC gets it below).
      const created = await pageApi(page, 'POST', '/api/songs', {
        title: SONG,
        slides: [
          { content: `<p>${SONG} words</p>`, sortOrder: 0, label: 'V1' },
        ],
      })
      expect(created.status).toBe(201)
      await expect
        .poll(
          async () =>
            (
              (await pageApi(page, 'GET', '/api/sync/status')).json as {
                data: { pendingCount: number }
              }
            ).data.pendingCount,
          SLOW,
        )
        .toBe(0)
      await context.close()
    })

    test('the church’s PC signs in with the same account and takes it over', async ({
      request,
    }) => {
      google.account = FOUNDER
      const started = await request.post('/api/sync/cloud/owner/sign-in', {
        data: { intent: 'manage' },
      })
      expect(started.status()).toBe(200)
      await followSignIn((await started.json()).data.authUrl)
      const owned = await (
        await request.get('/api/sync/cloud/owner/churches')
      ).json()
      expect(JSON.stringify(owned)).toContain(churchId)

      const recovered = await request.post(
        `/api/sync/cloud/owner/churches/${churchId}/recover`,
      )
      expect(recovered.ok()).toBe(true)
      await syncPc(request)
      // The browser's song came down with the church.
      await expect
        .poll(async () => {
          await request.post('/api/sync/now')
          const found = await (
            await request.get(`/api/songs/search?q=${encodeURIComponent(SONG)}`)
          ).json()
          return (found.data as { title: string }[]).map((s) => s.title)
        }, SLOW)
        .toContain(SONG)
    })

    test('joining: find the church, ask its administrator, and Check again opens it once added', async ({
      browser,
      request,
    }) => {
      const { context, page } = await signedInOnWeb(browser, MEMBER)
      await page.getByTestId('join-church-search').fill('grace')
      const result = page
        .getByTestId('join-church-result')
        .filter({ hasText: CHURCH.name })
      await expect(result).toContainText(CHURCH.city)
      await result.click()

      const instructions = page.getByTestId('join-instructions')
      await expect(instructions).toContainText(CHURCH.name)
      await expect(instructions).toContainText(MEMBER.email)
      await expect(instructions).toContainText('Settings › Users › Add user')
      await page.getByTestId('join-copy').click()
      const message = await page.evaluate(() => navigator.clipboard.readText())
      expect(message).toContain(MEMBER.email)
      expect(message).toContain(CHURCH.name)
      expect(message).toContain(publicApp.url)

      // Not added yet: it says so.
      await page.getByTestId('join-check-again').click()
      await expect(page.getByTestId('join-not-yet')).toBeVisible()

      // The church adds the email on its PC, as its administrator would.
      const added = await request.post('/api/users', {
        data: {
          name: 'E2E Web Member',
          email: MEMBER.email,
          permissions: ['songs.view', 'programs.view'],
        },
      })
      expect(added.ok()).toBe(true)
      memberUserId = (await added.json()).data.user.id
      await syncPc(request)

      await page.getByTestId('join-check-again').click()
      await expect(page.getByTestId('church-menu-name')).toHaveText(
        CHURCH.name,
        { timeout: 150_000 },
      )
      await waitForApp(page)
      // An app page (the control room, or the first one its user may see), never `/`: the landing page on the hub.
      expect(new URL(page.url()).pathname).not.toBe('/')
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(JSON.stringify(me.json)).toContain('E2E Web Member')
      await context.close()
    })

    test('a join link pasted in the join dialog joins at once; anything else is refused', async ({
      browser,
    }) => {
      const { context, page } = await signedInOnWeb(browser, {
        sub: 'google-web-other',
        email: 'web.other@example.com',
      })
      await page.getByTestId('join-church-link').fill('https://example.com/x')
      await page.getByTestId('join-church-link-open').click()
      await expect(
        page.getByText(
          'That isn’t a Church Hub join link. Check the link and try again.',
        ),
      ).toBeVisible()

      // A link from any host opens this app's own join page, its fragment
      // as it came.
      const fragment = `c=${'A'.repeat(16)}-${'b'.repeat(43)}&t=e2e-token&s=${encodeURIComponent(service.url)}`
      const opened = page.waitForEvent(
        'framenavigated',
        (frame) => frame === page.mainFrame() && frame.url().includes('/join#'),
      )
      await page
        .getByTestId('join-church-link')
        .fill(`https://elsewhere.example/join#${fragment}`)
      await page.getByTestId('join-church-link-open').click()
      expect((await opened).url()).toBe(`${publicApp.url}/join#${fragment}`)
      await context.close()
    })
  })
