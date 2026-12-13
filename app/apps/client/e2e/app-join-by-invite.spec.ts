import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { mintDevice } from './helpers/mint-device'
import { openPhoneApp, tapAppLink } from './helpers/paired-phone'
import { relayToService } from './helpers/relay-to-service'
import { SyncService } from './helpers/sync-service'

/**
 * An invite ("Invită în aplicație", `/<slug>/join#t=…`) opened in the phone
 * app connects the phone to that church's computer, as the web app joins
 * it (features/phone-join): the sync service names the computer's room,
 * the phone connects over WebRTC and signs in with the device token as
 * the invite's user, and the app starts there, signing in again at every
 * start. A phone already connected to a computer asks first. The hub's
 * backend is the test's sync service here (the phone reads Church Hub's
 * backends only).
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve (pc-over-webrtc.spec.ts).
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const HUB = 'https://hub.radiocrestin.ro'
const s3 = new FakeS3()
const service = new SyncService()

async function createUser(
  request: APIRequestContext,
  name: string,
  permissions = ['songs.view', 'control_room.view'],
) {
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  return { id: data.user.id as number, token: data.token as string }
}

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

/** Who the app is signed in as on the computer it reaches. */
function signedInAs(app: Page, computer: string) {
  return app
    .evaluate(async (origin) => {
      const response = await fetch(`${origin}/api/auth/me`)
      return ((await response.json()) as { data: { name: string } | null }).data
        ?.name
    }, computer)
    .catch(() => null)
}

test.describe
  .serial('Joining a church by an invite in the phone app', () => {
    test.setTimeout(120_000)

    const inviteeName = `E2E invitee ${Date.now()}`
    const pairedName = `E2E paired ${Date.now()}`
    let invitee = { id: 0, token: '' }
    let paired = { id: 0, token: '' }
    let invite = ''
    let stopRelay = () => {}

    test.beforeAll(async ({ request }) => {
      test.setTimeout(180_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      stopRelay = await relayToService(service.url)
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      expect(
        (
          await request.put('/api/remote-access', { data: { enabled: true } })
        ).ok(),
      ).toBe(true)
      // Settings › Server connection is for those who change settings.
      invitee = await createUser(request, inviteeName, [
        'songs.view',
        'control_room.view',
        'settings.view',
        'settings.edit',
      ])
      paired = await createUser(request, pairedName)
      // As the web app hands it out, on the hub; its own service stays named.
      const joinUrl = new URL(
        await mintDevice(request, invitee.id, 'E2E phone'),
      )
      invite = `${HUB}${joinUrl.pathname}${joinUrl.hash}`
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      try {
        await request.put('/api/remote-access', { data: { enabled: false } })
        expect((await request.delete('/api/sync/cloud')).ok()).toBe(true)
        for (const user of [invitee, paired]) {
          if (user.id) await request.delete(`/api/users/${user.id}`)
        }
      } finally {
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the invite is a short link the app maps to its join page', () => {
      expect(new URL(invite).pathname).toMatch(/^\/[a-z0-9-]+\/join$/)
      expect(new URL(invite).hash).toMatch(/^#t=/)
    })

    test('a phone not paired yet joins: connected, signed in as the invite’s user', async ({
      browser,
      baseURL,
    }) => {
      const { phone, app } = await openPhoneApp(browser, {}, baseURL)
      await hubIsTheService(app)
      await expect(
        app.getByRole('heading', { name: 'Connect to server' }),
      ).toBeVisible()

      await tapAppLink(app, invite)
      await expect
        .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
          timeout: 60_000,
        })
        .toBe(inviteeName)
      expect(new URL(app.url()).hash).toBe('')
      await expect(
        app.getByRole('heading', { name: 'Connect to server' }),
      ).toBeHidden()

      // Every start signs in again with the invite's device; Settings ›
      // Server connection names the invite, not the tunnel's address.
      await app.goto('/settings/connection')
      await expect
        .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
          timeout: 60_000,
        })
        .toBe(inviteeName)
      // In the computer's language (a spec before may have left it Romanian).
      await expect(app.getByTestId('joined-by-invite')).toHaveText(
        /^(Connected by invite|Conectat prin invitație)/,
      )
      await expect(app.locator('#settings-api-url')).toHaveValue('')
      await phone.close()
    })

    test('a phone connected to a computer asks before it switches', async ({
      browser,
      baseURL,
    }) => {
      const computer = baseURL as string
      const { phone, app } = await openPhoneApp(
        browser,
        {
          pairing: {
            token: paired.token,
            computer,
            pairing: { relay: 'http://127.0.0.1:9', room: 'none' },
          },
        },
        baseURL,
      )
      await hubIsTheService(app)
      const pairedComputer = () =>
        app.evaluate(() => localStorage.getItem('church-hub-api-url'))

      await tapAppLink(app, invite)
      const question = app.getByTestId('switch-church-question')
      await expect(question).toBeVisible({ timeout: 30_000 })
      await expect(question.getByRole('heading')).toContainText('Connect to')
      await question.getByRole('button', { name: 'Not now' }).click()
      await expect(question).toBeHidden()
      // Back in the app, on the computer it was paired with.
      await expect(app.getByText('Control room').first()).toBeVisible()
      expect(await pairedComputer()).toBe(computer)

      await tapAppLink(app, invite)
      await question.getByRole('button', { name: 'Connect' }).click()
      await expect
        .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
          timeout: 60_000,
        })
        .toBe(inviteeName)
      expect(await pairedComputer()).toBe('http://church-pc.invalid')
      await phone.close()
    })

    test('an invite that no longer works, or isn’t one, says so', async ({
      browser,
      baseURL,
    }) => {
      const { phone, app } = await openPhoneApp(browser, {}, baseURL)
      await hubIsTheService(app)
      const slug = new URL(invite).pathname.split('/')[1]
      const notice = app.getByTestId('session-notice')

      await tapAppLink(app, `${HUB}/${slug}/join#t=revoked-token`)
      await expect(notice).toHaveAttribute('data-notice', 'joinFailed.refused')
      await expect(app.getByTestId('app-link-exit')).toBeVisible()

      await tapAppLink(app, `${HUB}/join#c=not-a-church`)
      await expect(notice).toHaveAttribute('data-notice', 'joinFailed.invalid')
      await phone.close()
    })
  })
