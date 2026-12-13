import { type APIRequestContext, devices, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { escapeRegExp } from './helpers/escape-reg-exp'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  keepServerBusy,
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * Join a church by QR code or link (T-168): the PC mints a device token in
 * Settings > Phones and shows the link; a phone opens it on the public web
 * app, which binds it to the church and runs the full app on the church's
 * library, synced from the bucket into its own server (T-175), offline
 * too. Revoking the device ends that.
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

test.describe
  .serial('Join a church with a link', () => {
    test.setTimeout(180_000)

    const title = `E2E Join ${Date.now()}`
    let joinUrl = ''
    // The phone's own account: the picker would default to the newest user,
    // whoever an earlier spec on this worker left behind.
    let phoneUserId = 0

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, {
        // The public app calls the service from its own origin.
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async ({ request }) => {
      try {
        await request.delete('/api/sync/cloud')
        if (phoneUserId) await request.delete(`/api/users/${phoneUserId}`)
      } finally {
        // Whatever failed, the ports are let go for the next spec.
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC connects to the cloud and shows a join link for a new device', async ({
      page,
      request,
    }) => {
      await request.post('/api/songs', {
        data: {
          title,
          author: 'E2E Author',
          slides: [
            {
              content: '<p>Glory to God</p><p>in the highest</p>',
              sortOrder: 0,
              label: 'V1',
            },
          ],
        },
      })
      const phoneUser = await request.post('/api/users', {
        data: {
          name: `E2E Join phone ${Date.now()}`,
          // What the phone does here: reads songs, adds a program, syncs.
          permissions: ['songs.view', 'programs.create', 'settings.edit'],
        },
      })
      phoneUserId = (await phoneUser.json()).data.user.id

      // The shipped fixtures save Romanian; the assertions read English.
      await setAppLanguage(page, 'en')
      await page.goto('/settings/phones')
      await page.getByTestId('cloud-connect').click()
      await page.getByTestId('cloud-device-account').click()
      await page
        .locator(
          `[data-testid="cloud-device-account-option"][data-value="${phoneUserId}"] button`,
        )
        .click()
      await page.getByLabel('Device name').fill('E2E phone')
      await page.getByTestId('cloud-device-create').click()

      const qr = page.getByTestId('join-qr')
      await expect(qr).toBeVisible()
      joinUrl = (await qr.getAttribute('data-url')) ?? ''
      // Short: the church's address (from the PC's name: it isn't named),
      // and in the fragment, which no server logs, the 128-bit token and
      // the sync service (left out only for the hub's).
      expect(joinUrl).toMatch(
        new RegExp(
          `^${publicApp.url}/[a-z0-9]+(?:-[a-z0-9]+)+/join#t=chs_[A-Za-z0-9_-]{22}&s=${escapeRegExp(encodeURIComponent(service.url))}$`,
        ),
      )
      await expect(page.getByTestId('cloud-device')).toContainText('E2E phone')
      await publishAll(request)
    })

    test('a phone opens the link: it joins, forgets the link and has the songs, offline too', async ({
      browser,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      // The app runs under the church's address, though it isn't named.
      const slug = new URL(joinUrl).pathname.split('/')[1]
      await expect(page).toHaveURL(new RegExp(`^${publicApp.url}/${slug}/`))
      // The library arrives behind the open app, in its first sync.
      await waitForLibrary(page)
      expect(await findSong(page, title)).toBeTruthy()
      // Signed in for this visit only: the phone stores no login.
      expect(
        await page.evaluate(() => localStorage.getItem('church-hub-user-auth')),
      ).toBeNull()

      // Bound: it opens on the church's songs without the link.
      await page.evaluate(() => navigator.serviceWorker.ready)
      await page.goto(publicApp.url)
      await waitForApp(page)
      expect(await findSong(page, title)).toBeTruthy()

      // The service worker keeps the app, and the browser its database:
      // reloaded while its server is busy, the new one waits for the old
      // one's files instead of starting empty.
      await phone.setOffline(true)
      await keepServerBusy(page)
      await page.reload()
      await waitForApp(page)
      expect(await findSong(page, title)).toBeTruthy()
      await phone.close()
    })

    test('revoking the device on the PC removes it from the church', async ({
      page,
      browser,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const phonePage = await phone.newPage()
      await phonePage.goto(joinUrl)
      await waitForApp(phonePage)
      // Its first sync done: the revoke shows on the next call it makes.
      await waitForLibrary(phonePage)

      await setAppLanguage(page, 'en')
      await page.goto('/settings/phones')
      const device = page
        .getByTestId('cloud-device')
        .filter({ hasText: 'E2E phone' })
        .first()
      await device.getByRole('button', { name: 'Remove access' }).click()
      await page
        .getByTestId('cloud-device-revoke-confirm')
        .getByRole('button', { name: 'Remove access' })
        .click()
      await expect(device).toContainText('Access removed')

      // Still open: the next call its sync makes to the service finds it
      // out, and it leaves the church at once. It starts again where it
      // was, at the church's app address: the notice, not the church's
      // page (nor an offer to sign in for it).
      const slug = new URL(joinUrl).pathname.split('/')[1]
      await expect(phonePage).toHaveURL(
        new RegExp(`^${escapeRegExp(`${publicApp.url}/${slug}/`)}`),
      )
      await pageApi(phonePage, 'POST', '/api/schedules', {
        title: `E2E after the revoke ${Date.now()}`,
      })
      await pageApi(phonePage, 'POST', '/api/sync/now')
      await expect(phonePage.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'removed',
        { timeout: 30_000 },
      )
      await expect(phonePage).toHaveURL(
        new RegExp(`^${escapeRegExp(`${publicApp.url}/${slug}/`)}`),
      )
      await expect(
        phonePage.getByTestId('church-menu-sign-in-block'),
      ).toHaveCount(0)

      // Later, at the church's app address too (the browser keeps it until
      // it joins again): the notice, never a silent way back in.
      await phonePage.goto(`${publicApp.url}/${slug}/songs`)
      await expect(phonePage.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'removed',
        { timeout: 60_000 },
      )
      await expect(
        phonePage.getByTestId('church-menu-sign-in-block'),
      ).toHaveCount(0)

      // The same link no longer lets anyone in.
      await phonePage.goto(joinUrl)
      await expect(phonePage.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'joinFailed.refused',
      )
      await expect(phonePage).toHaveURL(`${publicApp.url}/`)
      await phone.close()
    })

    test('an old link (a released version’s) still joins; the read path in it is never read', async ({
      browser,
      request,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId: phoneUserId, name: 'E2E old-link phone' },
      })
      expect(minted.status()).toBe(201)
      const { churchId, token } = (await minted.json()).data
      // The read path's secret is the service's to name: a wrong one joins.
      const fragment = new URLSearchParams({
        c: `${churchId}-${'x'.repeat(43)}`,
        t: token,
        s: service.url,
      })
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(`${publicApp.url}/join#${fragment}`)
      await waitForApp(page)
      // It runs under the church's address, as a short link's phone does.
      const slug = new URL(joinUrl).pathname.split('/')[1]
      await expect(page).toHaveURL(new RegExp(`^${publicApp.url}/${slug}/`))
      await waitForLibrary(page)
      expect(await findSong(page, title)).toBeTruthy()
      await phone.close()
    })

    test('a link that is not a join link says so', async ({ browser }) => {
      const phone = await browser.newContext()
      const page = await phone.newPage()
      await page.goto(`${publicApp.url}/join#c=nope&t=x`)
      await expect(page.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'joinFailed.invalid',
      )
      // A short link with no token is none either.
      await page.goto(`${publicApp.url}/nu-exista/join#s=x`)
      await expect(page.getByTestId('session-notice')).toHaveAttribute(
        'data-notice',
        'joinFailed.invalid',
      )
      // An address no church has, or a token the church never gave, lets nobody in.
      const slug = new URL(joinUrl).pathname.split('/')[1]
      for (const link of [
        `nu-exista/join#t=chs_${'x'.repeat(22)}&s=${encodeURIComponent(service.url)}`,
        `${slug}/join#t=chs_${'x'.repeat(22)}&s=${encodeURIComponent(service.url)}`,
      ]) {
        await page.goto(`${publicApp.url}/${link}`)
        await expect(page.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'joinFailed.refused',
        )
      }
      await phone.close()
    })
  })
