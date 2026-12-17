import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * Sign in with Apple, beside Google, through better-auth on the
 * self-hosted backend, with Apple, Google and the bucket stood in for.
 * Apple's form post comes back to the client like Google's answer, with an
 * owner ticket for `apple:<sub>`; one email is one account, so Google with
 * the same email owns the same church; an email Apple hasn't verified is
 * refused; an Apple account is never a super admin; released apps, which
 * name no provider, still get Google; on https better-auth's state cookie
 * is SameSite=None so Apple's cross-site form post carries it; a backend
 * without Apple's settings offers Google alone.
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

const RETURN = 'http://127.0.0.1:9/callback'
const NONCE = 'e2e-apple-nonce-0001'
const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const service = new SyncService()

/** The account a ticket names (its payload, as the backend signed it). */
function ticketAccount(ticket: string) {
  const payload = ticket.split('_')[1].split('.')[0]
  return JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
    sub: string
    email: string
  }
}

function startUrl(params: Record<string, string>) {
  return `${service.url}/sync/owner/sign-in?${new URLSearchParams({
    returnUrl: RETURN,
    nonce: NONCE,
    ...params,
  })}`
}

/** A browser of its own: better-auth's cookies kept between its requests. */
const newBrowser = () => request.newContext()

const locationOf = (response: { headers(): Record<string, string> }) =>
  response.headers().location ?? ''

/** Follows redirects in `browser` until they leave the backend: the client's page. */
async function followToClient(
  browser: APIRequestContext,
  location: string,
): Promise<URL> {
  let next = location
  while (next.startsWith(service.url)) {
    next = locationOf(await browser.get(next, { maxRedirects: 0 }))
  }
  return new URL(next)
}

/** The client's answer: its query on the PC's loopback, else its fragment. */
const answerOf = (back: URL) =>
  back.hash ? new URLSearchParams(back.hash.slice(1)) : back.searchParams

/** A whole Apple sign-in, as a browser follows it, posting Apple's form from Apple's page. */
async function appleSignIn(
  returnUrl = RETURN,
  edit: (fields: URLSearchParams) => URLSearchParams = (fields) => fields,
): Promise<URLSearchParams> {
  const browser = await newBrowser()
  const start = await browser.get(startUrl({ provider: 'apple', returnUrl }), {
    maxRedirects: 0,
  })
  expect(start.status()).toBe(302)
  const { action, fields } = apple.answer(locationOf(start))
  const posted = await browser.post(action, {
    form: Object.fromEntries(edit(fields)),
    headers: { Origin: apple.url },
    maxRedirects: 0,
  })
  expect(posted.status()).toBe(302)
  const answer = answerOf(await followToClient(browser, locationOf(posted)))
  await browser.dispose()
  return answer
}

/** A whole Google sign-in (released apps name no provider). */
async function googleSignIn(params: Record<string, string> = {}) {
  const browser = await newBrowser()
  const start = await browser.get(startUrl(params), { maxRedirects: 0 })
  expect(new URL(locationOf(start)).origin).toBe(google.url)
  const chooser = await browser.get(locationOf(start), { maxRedirects: 0 })
  const answer = answerOf(await followToClient(browser, locationOf(chooser)))
  await browser.dispose()
  return answer
}

async function startService(env: Record<string, string>) {
  await service.start(s3.endpoint, {
    ...google.serviceEnv,
    ADMIN_EMAILS: apple.account.email,
    ...env,
  })
}

test.beforeAll(async () => {
  await s3.start()
  await apple.start()
  await google.start()
  await startService(apple.serviceEnv)
})

test.afterAll(async () => {
  await service.dispose()
  await apple.stop()
  await google.stop()
  await s3.stop()
})

test('an Apple sign-in, beside Google: the email only asked, an owner ticket for apple:<sub> that founds its church, Google with the same email owning it, never an admin ticket', async () => {
  await test.step('the backend offers Apple first, then Google', async () => {
    const response = await fetch(`${service.url}/sync/owner/providers`)
    expect(await response.json()).toEqual({ providers: ['apple', 'google'] })
  })
  await test.step('Apple’s authorization asks for the email only, answered by a form post to better-auth', async () => {
    const start = await fetch(startUrl({ provider: 'apple' }), {
      redirect: 'manual',
    })
    const authorize = new URL(start.headers.get('location') ?? '')
    expect(authorize.origin).toBe(apple.url)
    expect(Object.fromEntries(authorize.searchParams)).toMatchObject({
      client_id: apple.serviceEnv.APPLE_SERVICES_ID,
      redirect_uri: `${service.url}/accounts/callback/apple`,
      response_mode: 'form_post',
      scope: 'email',
    })
    expect(authorize.searchParams.get('state')).not.toContain(RETURN)
    const stateCookie = start.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith('church-hub.oauth_state='))
    expect(stateCookie).toContain('HttpOnly')
  })
  await test.step('an Apple sign-in hands back an owner ticket for apple:<sub>, which founds and lists its church', async () => {
    apple.account = {
      sub: '000123.e2eapple.found',
      email: 'Apple.Founder@Example.com',
    }
    const answer = await appleSignIn()
    expect(answer.get('nonce')).toBe(NONCE)
    expect(answer.get('error')).toBeNull()
    const ticket = answer.get('ticket') ?? ''
    expect(ticket).toMatch(/^cho_/)
    expect(ticketAccount(ticket)).toMatchObject({
      sub: 'apple:000123.e2eapple.found',
      email: 'apple.founder@example.com',
    })

    const founded = await fetch(`${service.url}/sync/member/churches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ticket}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `Apple E2E ${Date.now()}`,
        city: 'Iași',
        country: 'RO',
        userName: 'E2E Elder',
      }),
    })
    expect(founded.status).toBe(201)
    const listed = await fetch(`${service.url}/sync/member/churches`, {
      headers: { Authorization: `Bearer ${ticket}` },
    })
    const { churches } = (await listed.json()) as {
      churches: { isOwner: boolean }[]
    }
    expect(churches).toEqual([expect.objectContaining({ isOwner: true })])
  })
  await test.step('Google with the same email is the same account: it owns the same church', async () => {
    google.account = {
      sub: 'google-same-email',
      email: 'apple.founder@example.com',
    }
    const ticket = (await googleSignIn()).get('ticket') ?? ''
    expect(ticketAccount(ticket).sub).toBe('google-same-email')
    const listed = await fetch(`${service.url}/sync/member/churches`, {
      headers: { Authorization: `Bearer ${ticket}` },
    })
    const { churches } = (await listed.json()) as {
      churches: { isOwner: boolean }[]
    }
    expect(churches).toEqual([expect.objectContaining({ isOwner: true })])
  })
  await test.step('a web page gets the answer in its fragment, and an Apple account never an admin ticket', async () => {
    apple.account = {
      sub: '000123.e2eapple.admin',
      email: 'apple.member@example.com',
    }
    const answer = await appleSignIn('http://127.0.0.1:9/login')
    expect(answer.get('ticket')).toMatch(/^cho_/)
    expect(answer.get('adminTicket')).toBeNull()
  })
})

test('refused: unverified emails, a cancel, an answer in another browser or one never signed in, unknown providers and addresses, better-auth’s other routes; on https the state cookie is SameSite=None; without Apple’s settings, Google alone', async () => {
  await test.step('an email Apple hasn’t verified is refused', async () => {
    apple.fault = 'unverifiedEmail'
    const answer = await appleSignIn()
    expect(answer.get('error')).toBe('unverified_account')
    expect(answer.get('ticket')).toBeNull()
  })
  await test.step('an email Google hasn’t verified is refused, and never joins the account of that email', async () => {
    google.account = {
      sub: 'google-unverified',
      email: 'apple.founder@example.com',
      emailVerified: false,
    }
    const answer = await googleSignIn()
    expect(answer.get('error')).toBe('unverified_account')
    expect(answer.get('ticket')).toBeNull()
  })
  await test.step('cancelling at Apple comes back as Google’s cancel', async () => {
    const answer = await appleSignIn(
      RETURN,
      (fields) =>
        new URLSearchParams({
          state: fields.get('state') ?? '',
          error: 'user_cancelled_authorize',
        }),
    )
    expect(answer.get('error')).toBe('access_denied')
    expect(answer.get('ticket')).toBeNull()
  })
  await test.step('Apple’s answer in another browser (no state cookie) never reaches the client', async () => {
    const browser = await newBrowser()
    const start = await browser.get(startUrl({ provider: 'apple' }), {
      maxRedirects: 0,
    })
    const { action, fields } = apple.answer(locationOf(start))
    const elsewhere = await newBrowser()
    const posted = await elsewhere.post(action, {
      form: Object.fromEntries(fields),
      headers: { Origin: apple.url },
      maxRedirects: 0,
    })
    const ended = new URL(
      locationOf(await elsewhere.get(locationOf(posted), { maxRedirects: 0 })),
    )
    expect(ended.origin).toBe(service.url)
    expect(ended.pathname).toBe('/accounts/error')
    await browser.dispose()
    await elsewhere.dispose()
  })
  await test.step('finishing in a browser that never signed in answers not_signed_in', async () => {
    google.account = { sub: 'google-elsewhere', email: 'elsewhere@example.com' }
    const browser = await newBrowser()
    const start = await browser.get(startUrl({}), { maxRedirects: 0 })
    const chooser = await browser.get(locationOf(start), { maxRedirects: 0 })
    const callback = await browser.get(locationOf(chooser), { maxRedirects: 0 })
    await browser.dispose()
    const finish = new URL(locationOf(callback))
    expect(finish.pathname).toBe('/sync/auth/finish')
    const answer = await fetch(finish, { redirect: 'manual' })
    expect(
      new URL(answer.headers.get('location') ?? '').searchParams.get('error'),
    ).toBe('not_signed_in')
  })
  await test.step('an unknown provider, or an address outside the allowlist, is refused', async () => {
    expect(
      (await fetch(startUrl({ provider: 'github' }), { redirect: 'manual' }))
        .status,
    ).toBe(400)
    const elsewhere = startUrl({
      provider: 'apple',
      returnUrl: 'https://evil.example.com/login',
    })
    expect((await fetch(elsewhere, { redirect: 'manual' })).status).toBe(400)
    const forged = await fetch(`${service.url}/sync/auth/finish?flow=forged`, {
      redirect: 'manual',
    })
    expect(forged.status).toBe(400)
  })
  await test.step('better-auth’s other routes are closed', async () => {
    for (const path of [
      '/accounts/get-session',
      '/accounts/list-accounts',
      '/accounts/sign-in/social',
      '/accounts/link-social',
      '/accounts/delete-user',
    ]) {
      const response = await fetch(`${service.url}${path}`, {
        method: path.endsWith('get-session') ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Origin: service.url },
        body: path.endsWith('get-session') ? undefined : '{}',
      })
      expect(response.status, path).toBe(404)
    }
  })
  await test.step('on https, better-auth’s state cookie is SameSite=None; Secure, so Apple’s form post carries it', async () => {
    await service.dispose()
    await startService({
      ...apple.serviceEnv,
      PUBLIC_BASE_URL: 'https://hub.e2e.test/api',
    })
    const start = await fetch(startUrl({ provider: 'apple' }), {
      redirect: 'manual',
    })
    const authorize = new URL(start.headers.get('location') ?? '')
    expect(authorize.searchParams.get('redirect_uri')).toBe(
      'https://hub.e2e.test/api/accounts/callback/apple',
    )
    const stateCookie = start.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith('__Secure-church-hub.oauth_state='))
    expect(stateCookie).toContain('Secure')
    expect(stateCookie).toContain('SameSite=None')
  })
  await test.step('without Apple’s settings the backend offers Google alone, and Apple answers 503', async () => {
    await service.dispose()
    await startService({})
    const providers = await fetch(`${service.url}/sync/owner/providers`)
    expect(await providers.json()).toEqual({ providers: ['google'] })
    const start = await fetch(startUrl({ provider: 'apple' }), {
      redirect: 'manual',
    })
    expect(start.status).toBe(503)
    expect(await start.json()).toMatchObject({ code: 'not_configured' })
  })
})
