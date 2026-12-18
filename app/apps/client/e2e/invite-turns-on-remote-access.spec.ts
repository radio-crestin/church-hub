import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeS3 } from './helpers/fake-s3'
import { openPhoneApp, tapAppLink } from './helpers/paired-phone'
import { relayToService } from './helpers/relay-to-service'
import { SyncService } from './helpers/sync-service'

/**
 * An invite made with "Access from anywhere" off was a link the phone app
 * could never use: it joins only through the computer's room, so it said
 * "Couldn't reach the church computer". Making an invite (Settings › Phones
 * › Join with a link, or Share › Access) now turns it on first, saying so,
 * and the phone joins with the link; the Share form's switch no longer
 * disappears the moment it is turned on.
 */

test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const HUB = 'https://hub.radiocrestin.ro'
const s3 = new FakeS3()
const service = new SyncService()

/** The hub's backend, answered by the test's sync service (its relay too). */
async function hubIsTheService(app: Page) {
  await app.context().route(`${HUB}/api/**`, async (route) => {
    const url = new URL(route.request().url())
    const response = await route.fetch({
      url: `${service.url}${url.pathname.replace(/^\/api/, '')}${url.search}`,
    })
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
    })
  })
}

async function remoteAccessOn(request: APIRequestContext) {
  const response = await request.get('/api/remote-access')
  return (await response.json()).data.enabled as boolean
}

async function turnRemoteAccess(request: APIRequestContext, enabled: boolean) {
  const response = await request.put('/api/remote-access', {
    data: { enabled },
  })
  expect(response.ok()).toBe(true)
}

/** Who the app is signed in as on the computer it reaches. */
function signedInAs(app: Page) {
  return app
    .evaluate(async () => {
      const response = await fetch('http://church-pc.invalid/api/auth/me')
      return ((await response.json()) as { data: { name: string } | null }).data
        ?.name
    })
    .catch(() => null)
}

test.describe
  .serial('An invite turns on Access from anywhere', () => {
    test.setTimeout(120_000)

    const inviteeName = `E2E remote invitee ${Date.now()}`
    let inviteeId = 0
    let stopRelay = () => {}

    test.beforeAll(async ({ request }) => {
      test.setTimeout(180_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      stopRelay = await relayToService(service.url)
      // A run killed before its afterAll left the database connected.
      await turnRemoteAccess(request, false)
      await request.delete('/api/sync/cloud')
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      const created = await request.post('/api/users', {
        data: {
          name: inviteeName,
          permissions: ['songs.view', 'control_room.view'],
        },
      })
      inviteeId = (await created.json()).data.user.id
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      try {
        await turnRemoteAccess(request, false)
        await request.delete('/api/sync/cloud')
        if (inviteeId) await request.delete(`/api/users/${inviteeId}`)
      } finally {
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('Settings › Phones › Join with a link: making the link turns it on, and the phone app joins with it', async ({
      page,
      browser,
      baseURL,
      request,
    }) => {
      await turnRemoteAccess(request, false)
      await setAppLanguage(page, 'en')
      await page.goto('/settings/phones')

      await expect(page.getByTestId('remote-access-turns-on')).toHaveText(
        /Creating the link turns it on/,
      )
      await page.getByTestId('cloud-device-account').click()
      await page
        .locator(
          `[data-testid="cloud-device-account-option"][data-value="${inviteeId}"]`,
        )
        .click()
      await page.getByTestId('cloud-device-create').click()
      const invite = page.getByTestId('join-qr')
      await expect(invite).toBeVisible()
      expect(await remoteAccessOn(request)).toBe(true)
      await expect(page.getByTestId('remote-access-switch')).toHaveAttribute(
        'aria-checked',
        'true',
      )
      await expect(page.getByTestId('remote-access-turns-on')).toHaveCount(0)

      const link = new URL((await invite.getAttribute('data-url')) ?? '')
      const { phone, app } = await openPhoneApp(browser, {}, baseURL)
      await hubIsTheService(app)
      await tapAppLink(app, `${HUB}${link.pathname}${link.hash}`)
      await expect
        .poll(() => signedInAs(app), { timeout: 60_000 })
        .toBe(inviteeName)
      await phone.close()
    })

    test('Share › Access: the form says the link turns it on, keeps saying what it does, and the link is made with it on', async ({
      page,
      request,
    }) => {
      await turnRemoteAccess(request, false)
      await setAppLanguage(page, 'en')
      await page.goto('/present')
      await page.getByTestId('control-room-share-live').click()
      const modal = page.getByTestId('share-dialog')
      await modal.getByTestId('share-kind-access').click()

      const note = modal.getByTestId('remote-access-turns-on')
      await expect(note).toBeVisible()
      await modal
        .locator(
          `[data-testid="access-user-option"][data-user-id="${inviteeId}"]`,
        )
        .click()
      // Choosing who it signs in as leaves the form as it was.
      await expect(note).toBeVisible()
      await modal.getByTestId('access-link-create').click()

      await expect(modal.getByTestId('access-link-url')).toBeVisible()
      expect(await remoteAccessOn(request)).toBe(true)
    })
  })
