import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { APPLE_SERVICES_ID, FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'

/**
 * Deleting a Church Hub account, on the self-hosted backend with Apple,
 * Google and the bucket stood in for. The deletion is confirmed by
 * signing the same account in again (through better-auth); it ends the
 * account's sessions, its email's markers, the devices it opened and its
 * ownership, and revokes an Apple account's grant with the refresh token
 * its sign-in left, while every church keeps its data (a super admin
 * still finds the ownerless church). One email is one account, so its
 * ownership through Google ends too. Apple's own notifications end the
 * sessions (consent revoked) or delete the account (Apple account
 * deleted).
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

const RETURN = 'http://127.0.0.1:9/callback'
const NONCE = 'e2e-delete-nonce-0001'
const WEB = 'https://web.e2e.test'
const ADMIN = { sub: 'google-admin-e2e', email: 'admin.e2e@example.com' }
const RUN = Date.now()

const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const service = new SyncService()

type Account = { sub: string; email: string }

/** A ticket for the Apple account `sub` (its subject is `apple:<sub>`). */
const appleTicket = (account: Account) =>
  mintOwnerTicket({ sub: `apple:${account.sub}`, email: account.email })

const locationOf = (response: { headers(): Record<string, string> }) =>
  response.headers().location ?? ''

/**
 * Follows a sign-in in a browser (better-auth's cookies kept) until it
 * leaves the backend; `toProvider` plays the provider's part. A browser
 * of its own unless `kept` is given, which then holds the session. The
 * client's answer: its query on the PC's loopback, else its fragment.
 */
async function signInThrough(
  url: string,
  toProvider: (browser: APIRequestContext, at: string) => Promise<string>,
  kept?: APIRequestContext,
) {
  const browser = kept ?? (await request.newContext())
  const start = await browser.get(url, { maxRedirects: 0 })
  let next = await toProvider(browser, locationOf(start))
  while (next.startsWith(service.url)) {
    next = locationOf(await browser.get(next, { maxRedirects: 0 }))
  }
  if (!kept) await browser.dispose()
  const back = new URL(next)
  return back.hash ? new URLSearchParams(back.hash.slice(1)) : back.searchParams
}

/** Starts a church owned by the ticket's account; its id and the web device's token. */
async function foundChurch(ticket: string, name: string) {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ticket}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      city: 'Iași',
      country: 'RO',
      userName: 'E2E Elder',
    }),
  })
  expect(response.status).toBe(201)
  return (await response.json()) as { churchId: string; token: string }
}

/** The churches the ticket's account lists on the web app. */
async function churchesOf(ticket: string, query = '') {
  const response = await fetch(
    `${service.url}/sync/member/churches?${new URLSearchParams({ query })}`,
    { headers: { Authorization: `Bearer ${ticket}` } },
  )
  expect(response.status).toBe(200)
  return (
    (await response.json()) as {
      churches: { churchId: string; isOwner: boolean }[]
    }
  ).churches
}

/** Whether the sign-in a browser keeps still renews, as the web app asks. */
async function sessionStatus(browser: APIRequestContext): Promise<number> {
  const response = await browser.post(
    `${service.url}/sync/member/session/refresh`,
    { headers: { Origin: WEB } },
  )
  return response.status()
}

/** Starts deleting the ticket's account: the provider's sign-in to confirm it. */
async function startDeletion(ticket: string): Promise<string> {
  const response = await fetch(`${service.url}/sync/member/account/deletion`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ticket}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ returnUrl: RETURN, nonce: NONCE }),
  })
  expect(response.status).toBe(200)
  return ((await response.json()) as { url: string }).url
}

/** A sign-in with Apple (its form post, from Apple's page), and the client's answer. */
const confirmWithApple = (url: string, kept?: APIRequestContext) =>
  signInThrough(
    url,
    async (browser, authorize) => {
      const { action, fields } = apple.answer(authorize)
      const posted = await browser.post(action, {
        form: Object.fromEntries(fields),
        headers: { Origin: apple.url },
        maxRedirects: 0,
      })
      return locationOf(posted)
    },
    kept,
  )

/** A browser that signed in on the web app with Apple as `account`, its session kept. */
async function appleSession(account: Account): Promise<APIRequestContext> {
  apple.account = account
  const browser = await request.newContext()
  await confirmWithApple(
    `${service.url}/sync/owner/sign-in?${new URLSearchParams({ provider: 'apple', returnUrl: `${WEB}/login`, nonce: NONCE })}`,
    browser,
  )
  return browser
}

/** A sign-in with Google (its account chooser), and the client's answer. */
const confirmWithGoogle = (url: string) =>
  signInThrough(url, async (browser, chooser) =>
    locationOf(await browser.get(chooser, { maxRedirects: 0 })),
  )

/** A super admin's ticket, from a Google sign-in on the allowlist, back to the web app's sign-in page. */
async function adminTicket(): Promise<string> {
  google.account = ADMIN
  const ticket = (
    await confirmWithGoogle(
      `${service.url}/sync/owner/sign-in?${new URLSearchParams({ returnUrl: `${WEB}/login`, nonce: NONCE })}`,
    )
  ).get('adminTicket')
  expect(ticket).toMatch(/^cha_/)
  return ticket as string
}

/** Whether the church's web device still reaches the church. */
async function deviceStatus(churchId: string, token: string): Promise<number> {
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/device`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  return response.status
}

/** A notification from Apple, posted to the backend. */
const notify = (body: { payload: string }) =>
  fetch(`${service.url}/sync/apple/notifications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

test.beforeAll(async () => {
  await s3.start()
  await apple.start()
  await google.start()
  await service.start(s3.endpoint, {
    ...apple.serviceEnv,
    ...google.serviceEnv,
    ADMIN_EMAILS: ADMIN.email,
    ALLOWED_ORIGINS: WEB,
  })
})

test.afterAll(async () => {
  await service.dispose()
  await apple.stop()
  await google.stop()
  await s3.stop()
})

test('an account is deleted only when the same account confirms it: Apple’s grant revoked, Google alike, one email one account, and by Apple’s notifications; every church keeps its data', async () => {
  await test.step('an Apple account deletes itself: confirmed with Apple, its grant revoked, its church kept', async () => {
    const account = {
      sub: `000123.delete.${RUN}`,
      email: `delete.${RUN}@example.com`,
    }
    const ticket = appleTicket(account)
    const name = `E2E Deleted Owner ${RUN}`
    const church = await foundChurch(ticket, name)
    const browser = await appleSession(account)
    expect(await sessionStatus(browser)).toBe(200)

    const url = await startDeletion(ticket)
    expect(url).toContain(`${service.url}/sync/auth/start?flow=`)
    apple.account = account
    const revokedBefore = apple.revoked.length
    const answer = await confirmWithApple(url)
    expect(answer.get('nonce')).toBe(NONCE)
    expect(answer.get('deleted')).toBe('1')
    expect(answer.get('appleRevoke')).toBeNull()
    expect(answer.get('ticket')).toBeNull()

    // Apple's grant is revoked with the refresh token the confirming sign-in left.
    expect(apple.revoked.slice(revokedBefore)).toEqual([
      {
        token: expect.stringMatching(/^apple-refresh-/),
        hint: 'refresh_token',
        clientId: APPLE_SERVICES_ID,
      },
    ])
    // The account is gone: its sessions, its churches, the device it opened.
    expect(await sessionStatus(browser)).toBe(401)
    await browser.dispose()
    expect(await churchesOf(appleTicket(account))).toEqual([])
    expect(await deviceStatus(church.churchId, church.token)).toBe(401)

    // The church stays, ownerless, for a super admin to find.
    const found = await churchesOf(await adminTicket(), name)
    expect(found.map((one) => one.churchId)).toEqual([church.churchId])
  })
  await test.step('only the same account confirms a deletion; another one changes nothing', async () => {
    const account = {
      sub: `000123.keep.${RUN}`,
      email: `keep.${RUN}@example.com`,
    }
    const ticket = appleTicket(account)
    const church = await foundChurch(ticket, `E2E Kept Owner ${RUN}`)
    const url = await startDeletion(ticket)
    apple.account = {
      sub: `000123.someone.${RUN}`,
      email: `someone.${RUN}@example.com`,
    }
    const revokedBefore = apple.revoked.length

    const answer = await confirmWithApple(url)
    expect(answer.get('error')).toBe('wrong_account')
    expect(answer.get('deleted')).toBeNull()
    expect(apple.revoked.length).toBe(revokedBefore)
    expect(await churchesOf(ticket)).toEqual([
      expect.objectContaining({ churchId: church.churchId, isOwner: true }),
    ])
  })
  await test.step('a Google account deletes itself the same way, with nothing to revoke', async () => {
    const account = {
      sub: `google-delete-${RUN}`,
      email: `google.delete.${RUN}@example.com`,
    }
    const ticket = mintOwnerTicket(account)
    await foundChurch(ticket, `E2E Google Owner ${RUN}`)
    const url = await startDeletion(ticket)
    google.account = account
    const revokedBefore = apple.revoked.length

    const answer = await confirmWithGoogle(url)
    expect(answer.get('deleted')).toBe('1')
    expect(apple.revoked.length).toBe(revokedBefore)
    expect(await churchesOf(ticket)).toEqual([])
  })
  await test.step('one email is one account: deleting it through Apple ends its ownership through Google too', async () => {
    const email = `both.${RUN}@example.com`
    const viaGoogle = mintOwnerTicket({ sub: `google-both-${RUN}`, email })
    await foundChurch(viaGoogle, `E2E Both Owner ${RUN}`)
    const viaApple = { sub: `000123.both.${RUN}`, email }
    const url = await startDeletion(appleTicket(viaApple))
    apple.account = viaApple

    expect((await confirmWithApple(url)).get('deleted')).toBe('1')
    expect(await churchesOf(viaGoogle)).toEqual([])
  })
  await test.step('Apple’s notifications: consent revoked signs the account out, a deleted Apple account is deleted', async () => {
    const account = {
      sub: `000123.notified.${RUN}`,
      email: `notified.${RUN}@example.com`,
    }
    // A real Apple sign-in keeps the account's email for Apple's notifications.
    apple.account = account
    const ticket = (
      await confirmWithApple(
        `${service.url}/sync/owner/sign-in?${new URLSearchParams({ provider: 'apple', returnUrl: RETURN, nonce: NONCE })}`,
      )
    ).get('ticket') as string
    const church = await foundChurch(ticket, `E2E Notified Owner ${RUN}`)

    // A forged notification is refused.
    expect(
      (await notify(apple.notification('account-delete', account.sub, true)))
        .status,
    ).toBe(400)

    const revoked = await appleSession(account)
    expect(await sessionStatus(revoked)).toBe(200)
    expect(
      (await notify(apple.notification('consent-revoked', account.sub))).status,
    ).toBe(200)
    expect(await sessionStatus(revoked)).toBe(401)
    expect(await churchesOf(appleTicket(account))).toHaveLength(1)

    const deleted = await appleSession(account)
    expect(await sessionStatus(deleted)).toBe(200)
    expect(
      (await notify(apple.notification('account-delete', account.sub))).status,
    ).toBe(200)
    expect(await sessionStatus(deleted)).toBe(401)
    await Promise.all([revoked.dispose(), deleted.dispose()])
    expect(await churchesOf(appleTicket(account))).toEqual([])
    expect(await deviceStatus(church.churchId, church.token)).toBe(401)
  })
})
