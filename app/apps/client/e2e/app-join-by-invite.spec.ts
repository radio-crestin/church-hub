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
  permissions: string[],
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

/**
 * An invite as the computer hands it out without the church's address,
 * the shape people paste from a chat:
 * `/join#c=<church>-<read secret>&t=chs_…&p=<room>&s=<hub's API>`.
 */
async function longInvite(request: APIRequestContext, userId: number) {
  const minted = await request.post('/api/sync/cloud/devices', {
    data: { userId, name: 'E2E pasted invite' },
  })
  expect(minted.status()).toBe(201)
  const { churchId, token } = (await minted.json()).data
  const remoteAccess = await request.get('/api/remote-access')
  const { secret } = (await remoteAccess.json()).data
  const fragment = new URLSearchParams({
    c: `${churchId}-${'x'.repeat(43)}`,
    t: token,
    p: secret,
    s: `${HUB}/api`,
  })
  return `${HUB}/join#${fragment}`
}

/** A link pasted on the phone's Connect screen, then "Test connection". */
async function pasteOnConnectScreen(app: Page, link: string) {
  await app.getByTestId('phone-start-connect').click()
  await app.locator('#api-url').fill(link)
  await app.getByRole('button', { name: 'Test connection' }).click()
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

/** The computer's poll for offers, held by the hub a second or more. */
const heldOffersPoll = /GET \/signal\/:secret\/offers 200 \d{4,}ms/

/**
 * When the phone's connections were signaled, in ms since the epoch: for
 * each offer the relay took, when the phone read the computer's answer
 * (`offered`, `answered`), and when the app loaded a page (`loads`).
 */
function joinTimeline(app: Page) {
  const offered = new Map<string, number>()
  const timeline = {
    answers: [] as Array<{ offered: number; answered: number }>,
    loads: [] as number[],
  }
  app.on('load', () => timeline.loads.push(Date.now()))
  app.on('response', async (response) => {
    const { pathname } = new URL(response.url())
    const method = response.request().method()
    if (method === 'POST' && /\/signal\/[^/]+\/offer$/.test(pathname)) {
      const { sessionId } = await response.json()
      offered.set(sessionId, Date.now())
      return
    }
    const sessionId = /\/signal\/[^/]+\/answer\/([^/]+)$/.exec(pathname)?.[1]
    const offeredAt = sessionId && offered.get(sessionId)
    if (!offeredAt) return
    const read = await response.json().catch(() => null)
    if (read?.answer) {
      timeline.answers.push({ offered: offeredAt, answered: Date.now() })
    }
  })
  return timeline
}

test.describe
  .serial('Joining a church by an invite in the phone app', () => {
    test.setTimeout(120_000)

    const inviteeName = `E2E invitee ${Date.now()}`
    let invitee = { id: 0, token: '' }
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
        if (invitee.id) await request.delete(`/api/users/${invitee.id}`)
      } finally {
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a phone not paired yet joins by the invite’s short link, or by it pasted with spaces and invisible characters around it: signed in as the invite’s user', async ({
      browser,
      baseURL,
      request,
    }) => {
      expect(new URL(invite).pathname).toMatch(/^\/[a-z0-9-]+\/join$/)
      expect(new URL(invite).hash).toMatch(/^#t=/)
      await test.step('the invite’s link', async () => {
        const { phone, app } = await openPhoneApp(browser, {}, baseURL)
        await hubIsTheService(app)
        await expect(app.getByTestId('phone-start')).toBeVisible()

        await tapAppLink(app, invite)
        await expect
          .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
            timeout: 60_000,
          })
          .toBe(inviteeName)
        expect(new URL(app.url()).hash).toBe('')
        await expect(app.getByTestId('phone-start')).toBeHidden()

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
          /^(Connected by invitation|Conectat printr-o invitație)/,
        )
        await expect(app.locator('#settings-api-url')).toHaveValue('')
        await phone.close()
      })
      await test.step('the invite pasted on the Connect screen', async () => {
        const pasted = await longInvite(request, invitee.id)
        const { phone, app } = await openPhoneApp(browser, {}, baseURL)
        await hubIsTheService(app)

        await pasteOnConnectScreen(app, `\n  ${pasted}\u200B \n`)
        await expect
          .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
            timeout: 60_000,
          })
          .toBe(inviteeName)
        expect(new URL(app.url()).hash).toBe('')
        await expect(app.getByTestId('phone-start')).toBeHidden()
        await phone.close()
      })
    })

    test('signing out on the phone leaves the computer: it starts over on the Connect screen and doesn’t sign itself back in', async ({
      browser,
      baseURL,
    }) => {
      const { phone, app } = await openPhoneApp(browser, {}, baseURL)
      await hubIsTheService(app)
      await tapAppLink(app, invite)
      await expect
        .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
          timeout: 60_000,
        })
        .toBe(inviteeName)

      await app
        .getByRole('button', { name: /^(Open menu|Deschide meniul)$/ })
        .click()
      await app.getByRole('button', { name: /^(Account|Cont)$/ }).click()
      await app
        .getByRole('button', { name: /^(Sign out|Deconectează-te)$/ })
        .click()
      await expect(app.getByTestId('phone-start')).toBeVisible({
        timeout: 15_000,
      })

      // Its next start too: nothing left to sign in with.
      await app.reload()
      await expect(app.getByTestId('phone-start')).toBeVisible({
        timeout: 15_000,
      })
      expect(
        await app.evaluate(() =>
          [
            'church-hub-api-url',
            'church-hub-user-auth',
            'church-hub-joined-device',
            'church-hub-remote-pairing',
          ].filter((key) => localStorage.getItem(key) !== null),
        ),
      ).toEqual([])
      await phone.close()
    })

    test('joining is quick: the computer answers a phone’s offer at once, its poll held by the hub; its first reply on a new connection isn’t held up; it asks the hub about the device once for the two sign-ins', async ({
      browser,
      baseURL,
    }) => {
      const { phone, app } = await openPhoneApp(browser, {}, baseURL)
      await hubIsTheService(app)
      const timeline = joinTimeline(app)
      const logBefore = service.log.length

      await tapAppLink(app, invite)
      await expect
        .poll(() => signedInAs(app, 'http://church-pc.invalid'), {
          timeout: 60_000,
        })
        .toBe(inviteeName)
      await phone.close()

      // Two connections: the join's, then the app's own at its start. With
      // the computer polling every 2 s, an answer took up to 2 s more.
      expect(timeline.answers).toHaveLength(2)
      for (const { offered, answered } of timeline.answers) {
        expect(answered - offered).toBeLessThan(1500)
      }
      const log = service.log.slice(logBefore)
      expect(log).toMatch(heldOffersPoll)
      // The join connects, signs in over the new connection, then reloads
      // the app: the computer's first reply on it took a second more while
      // its WebRTC stack reused a DTLS record number the phone dropped.
      const joined = timeline.answers[0].answered
      const reload = timeline.loads.find((at) => at > joined)
      expect(reload).toBeDefined()
      expect((reload ?? 0) - joined).toBeLessThan(800)
      // The sign-in at the app's start reuses the join's check (none at all
      // when an earlier test's join with this invite was checked lately).
      expect(
        (log.match(/GET \/sync\/churches\/:churchId\/device /g) ?? []).length,
      ).toBeLessThanOrEqual(1)
    })

    test('an invite that no longer works, or isn’t one, says so, by link or pasted; a web page’s address never passes for a church computer', async ({
      browser,
      baseURL,
    }) => {
      await test.step('by link', async () => {
        const { phone, app } = await openPhoneApp(browser, {}, baseURL)
        await hubIsTheService(app)
        const slug = new URL(invite).pathname.split('/')[1]
        const notice = app.getByTestId('session-notice')

        await tapAppLink(app, `${HUB}/${slug}/join#t=revoked-token`)
        await expect(notice).toHaveAttribute(
          'data-notice',
          'joinFailed.refused',
        )
        await expect(app.getByTestId('app-link-exit')).toBeVisible()

        await tapAppLink(app, `${HUB}/join#c=not-a-church`)
        await expect(notice).toHaveAttribute(
          'data-notice',
          'joinFailed.invalid',
        )
        await phone.close()
      })
      await test.step('pasted', async () => {
        const { phone, app } = await openPhoneApp(browser, {}, baseURL)
        await hubIsTheService(app)
        const slug = new URL(invite).pathname.split('/')[1]

        await pasteOnConnectScreen(app, `${HUB}/${slug}/join#t=revoked-token`)
        await expect(app.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'joinFailed.refused',
        )
        await phone.close()
      })
      await test.step('a web page’s address', async () => {
        const { phone, app } = await openPhoneApp(browser, {}, baseURL)
        // The hub answers any page with the web app, `/join/ping` too.
        await app.context().route(`${HUB}/join/ping`, (route) =>
          route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><title>Church Hub</title>',
          }),
        )

        await pasteOnConnectScreen(app, `${HUB}/join`)
        await expect(
          app.getByText('That address isn’t a Church Hub computer.', {
            exact: false,
          }),
        ).toBeVisible()
        await expect(
          app.getByRole('button', { name: 'Save and continue' }),
        ).toBeDisabled()
        expect(
          await app.evaluate(() => localStorage.getItem('church-hub-api-url')),
        ).toBeNull()
        await phone.close()
      })
    })
  })
