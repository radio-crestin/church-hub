import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * Signing in on production's settings as they are today, by their names:
 * the Google client and the callbacks registered on it before better-auth
 * (OWNER_REDIRECT_URI, ADMIN_REDIRECT_URI), no BETTER_AUTH_SECRET (one is
 * derived, and the backend says so), no Apple keys, no Telnyx key. Google
 * alone is offered, and Google is sent back to the registered owner
 * callback exactly, from which a released app's sign-in (no provider
 * named) finishes with its ticket; Apple and email answer 503; better-auth's
 * own callback route answers too, for later.
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

const RETURN = 'http://127.0.0.1:9/callback'
const NONCE = 'e2e-production-nonce-01'
const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()

const locationOf = (response: { headers(): Record<string, string> }) =>
  response.headers().location ?? ''

const startUrl = (params: Record<string, string> = {}) =>
  `${service.url}/sync/owner/sign-in?${new URLSearchParams({ returnUrl: RETURN, nonce: NONCE, ...params })}`

/** Follows redirects in `browser` until they leave the backend: the client's page. */
async function followToClient(browser: APIRequestContext, location: string) {
  let next = location
  while (next.startsWith(service.url)) {
    next = locationOf(await browser.get(next, { maxRedirects: 0 }))
  }
  return new URL(next)
}

test.beforeAll(async () => {
  await s3.start()
  await google.start()
  await service.start(s3.endpoint, {
    ...google.serviceEnv,
    PUBLIC_BASE_URL: service.url,
    PUBLIC_BASE_URL_ALIASES: 'https://church-hub-api.e2e.test',
    OWNER_REDIRECT_URI: `${service.url}/sync/owner/callback`,
    ADMIN_REDIRECT_URI: 'http://localhost:8788/admin/callback',
    YOUTUBE_REDIRECT_URI: `${service.url}/auth/youtube/callback`,
    DRIVE_REDIRECT_URI: `${service.url}/auth/drive/callback`,
    BACKUP_REDIRECT_URI: `${service.url}/backup/callback`,
  })
})

test.afterAll(async () => {
  await service.dispose()
  await google.stop()
  await s3.stop()
})

test('production’s sign-in: Google alone offered, Apple and email 503; a released app’s owner callback finishes with its ticket; a PC sign-in’s session renews nothing; a missing BETTER_AUTH_SECRET is derived and said', async () => {
  await test.step('Google alone is offered; Apple and email answer 503', async () => {
    const providers = await fetch(`${service.url}/sync/owner/providers`)
    expect(await providers.json()).toEqual({ providers: ['google'] })
    for (const provider of ['apple', 'email']) {
      const start = await fetch(startUrl({ provider }), { redirect: 'manual' })
      expect(start.status, provider).toBe(503)
    }
  })
  await test.step('a released app’s sign-in goes to Google with the registered owner callback, and finishes with its ticket', async () => {
    google.account = {
      sub: 'google-production',
      email: 'Production@Example.com',
    }
    const browser = await request.newContext()
    const start = await browser.get(startUrl(), { maxRedirects: 0 })
    const authorize = new URL(locationOf(start))
    expect(authorize.origin).toBe(google.url)
    expect(authorize.searchParams.get('redirect_uri')).toBe(
      `${service.url}/sync/owner/callback`,
    )

    const chooser = await browser.get(authorize.toString(), { maxRedirects: 0 })
    const back = new URL(locationOf(chooser))
    expect(`${back.origin}${back.pathname}`).toBe(
      `${service.url}/sync/owner/callback`,
    )
    const answer = (await followToClient(browser, back.toString())).searchParams
    await browser.dispose()
    expect(answer.get('nonce')).toBe(NONCE)
    expect(answer.get('error')).toBeNull()
    const payload = (answer.get('ticket') ?? '').split('_')[1].split('.')[0]
    expect(
      JSON.parse(Buffer.from(payload, 'base64url').toString()),
    ).toMatchObject({
      sub: 'google-production',
      email: 'production@example.com',
    })
  })
  await test.step('the session a PC sign-in makes renews nothing: refused and taken away before its finish, none left after it', async () => {
    google.account = { sub: 'google-pc', email: 'pc.owner@example.com' }
    const browser = await request.newContext()
    const refresh = () =>
      browser.post(`${service.url}/sync/member/session/refresh`, {
        headers: { Origin: service.url },
      })
    /** A PC sign-in up to better-auth's callback: the address of its finish. */
    const upToFinish = async () => {
      const start = await browser.get(startUrl(), { maxRedirects: 0 })
      const chooser = await browser.get(locationOf(start), { maxRedirects: 0 })
      const callback = await browser.get(locationOf(chooser), {
        maxRedirects: 0,
      })
      expect(locationOf(callback)).toContain('/sync/auth/finish?flow=')
      return locationOf(callback)
    }

    // Just made, before its finish: refused, and taken away.
    const early = await upToFinish()
    expect((await refresh()).status()).toBe(401)
    const refused = await browser.get(early, { maxRedirects: 0 })
    expect(new URL(locationOf(refused)).searchParams.get('error')).toBe(
      'not_signed_in',
    )

    // Finished: the PC gets its ticket, the browser loses the session.
    const finish = await browser.get(await upToFinish(), { maxRedirects: 0 })
    expect(new URL(locationOf(finish)).searchParams.get('ticket')).toMatch(
      /^cho_/,
    )
    expect(
      finish
        .headersArray()
        .some(
          ({ name, value }) =>
            name.toLowerCase() === 'set-cookie' &&
            value.includes('session_token=') &&
            value.includes('Max-Age=0'),
        ),
    ).toBe(true)
    expect((await refresh()).status()).toBe(401)
    await browser.dispose()
  })
  await test.step('without BETTER_AUTH_SECRET the backend derives one and says so; better-auth’s own callback still answers', async () => {
    expect(service.log).toContain('BETTER_AUTH_SECRET is unset')
    const callback = await fetch(`${service.url}/accounts/callback/google`, {
      redirect: 'manual',
    })
    expect(callback.status).not.toBe(404)
    expect(callback.status).toBeLessThan(500)
  })
})
