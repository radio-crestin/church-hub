import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { ALERT_TO, EMAIL_FROM, FakeTelnyx } from './helpers/fake-telnyx'
import { SyncService } from './helpers/sync-service'

/**
 * Signing in with a code sent to one's email, on the self-hosted backend
 * with Telnyx and the bucket stood in for: the backend's code page, a
 * 6-digit code sent from EMAIL_FROM through Telnyx (its key, an
 * idempotency key, the visitor's language), an owner ticket for
 * `email:<address>`; a code dies after 5 wrong tries; one code a minute
 * per address; codes are kept sealed in the bucket, the day's ledger only
 * for its day. With a daily limit of
 * 3 emails, the 2nd code takes the last code slot and the one alert goes
 * to ADMIN_ALERT_EMAIL; the 3rd is refused, and no second alert goes out.
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 })

const RETURN = 'http://127.0.0.1:9/callback'
const NONCE = 'e2e-email-nonce-0001'
const RUN = Date.now()
const s3 = new FakeS3()
const telnyx = new FakeTelnyx()
const google = new FakeGoogle()
const service = new SyncService()

const locationOf = (response: { headers(): Record<string, string> }) =>
  response.headers().location ?? ''

/** The account a ticket names (its payload, as the backend signed it). */
function ticketAccount(ticket: string) {
  const payload = ticket.split('_')[1].split('.')[0]
  return JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
    sub: string
    email: string
  }
}

/** A browser at the code page of a new email sign-in; the page's address. */
async function openCodePage(): Promise<{
  browser: APIRequestContext
  page: string
}> {
  const browser = await request.newContext()
  const start = await browser.get(
    `${service.url}/sync/owner/sign-in?${new URLSearchParams({ provider: 'email', returnUrl: RETURN, nonce: NONCE })}`,
    { maxRedirects: 0 },
  )
  expect(start.status()).toBe(302)
  return { browser, page: locationOf(start) }
}

/** What the page posts to better-auth, from the page's origin, in `lang`. */
function post(
  browser: APIRequestContext,
  path: string,
  data: object,
  lang = 'en',
) {
  return browser.post(`${service.url}/accounts${path}`, {
    data,
    headers: { Origin: service.url, 'Accept-Language': lang },
  })
}

const askCode = (browser: APIRequestContext, email: string, lang = 'en') =>
  post(
    browser,
    '/email-otp/send-verification-otp',
    { email, type: 'sign-in' },
    lang,
  )

const signIn = (browser: APIRequestContext, email: string, otp: string) =>
  post(browser, '/sign-in/email-otp', { email, otp })

/** Finishes the sign-in the page started: the client's answer. */
async function finish(browser: APIRequestContext, page: string) {
  const flow = new URL(page).searchParams.get('flow') ?? ''
  const answer = await browser.get(
    `${service.url}/sync/auth/finish?flow=${flow}`,
    {
      maxRedirects: 0,
    },
  )
  return new URL(locationOf(answer)).searchParams
}

async function startService(env: Record<string, string> = {}) {
  await service.start(s3.endpoint, {
    ...google.serviceEnv,
    ...telnyx.serviceEnv,
    ...env,
  })
}

test.beforeAll(async () => {
  await s3.start()
  await telnyx.start()
  await google.start()
  await startService()
})

test.afterAll(async () => {
  await service.dispose()
  await telnyx.stop()
  await google.stop()
  await s3.stop()
})

test('the backend offers email beside Google', async () => {
  const response = await fetch(`${service.url}/sync/owner/providers`)
  expect(await response.json()).toEqual({ providers: ['google', 'email'] })
})

test('an email sign-in opens the backend’s code page, under its own CSP', async () => {
  const { browser, page } = await openCodePage()
  expect(new URL(page).pathname).toBe('/sync/auth/email')
  const shown = await browser.get(page)
  expect(shown.status()).toBe(200)
  expect(shown.headers()['content-security-policy']).toContain(
    "script-src 'nonce-",
  )
  expect(await shown.text()).toContain('data-testid="email-sign-in-form"')
  await browser.dispose()
})

test('a code sent through Telnyx signs the address in, with an owner ticket for email:<address>', async () => {
  const email = `Code.${RUN}@Example.com`
  const { browser, page } = await openCodePage()
  expect((await askCode(browser, email, 'ro')).status()).toBe(200)

  const [sent] = telnyx.to(email.toLowerCase())
  expect(sent.authorization).toBe(`Bearer ${telnyx.serviceEnv.TELNYX_API_KEY}`)
  expect(sent.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  expect(sent.from.email).toBe(EMAIL_FROM)
  expect(sent.subject).toMatch(/^Codul tău Church Hub: \d{6}$/)

  expect(
    (
      await signIn(browser, email, telnyx.codeFor(email.toLowerCase()))
    ).status(),
  ).toBe(200)
  const answer = await finish(browser, page)
  expect(answer.get('nonce')).toBe(NONCE)
  expect(ticketAccount(answer.get('ticket') ?? '')).toMatchObject({
    sub: `email:code.${RUN}@example.com`,
    email: `code.${RUN}@example.com`,
  })
  await browser.dispose()
})

test('codes are kept sealed in the bucket, never as written', async () => {
  const email = `sealed.${RUN}@example.com`
  const { browser } = await openCodePage()
  await askCode(browser, email)
  const code = telnyx.codeFor(email)
  const kept = [...s3.objects].filter(([key]) => key.includes('/auth-codes/'))
  expect(kept.length).toBeGreaterThan(0)
  for (const [key, body] of kept) {
    expect(key).not.toContain(email)
    expect(body.toString('latin1')).not.toContain(code)
  }
  await browser.dispose()
})

test('a code dies after 5 wrong tries', async () => {
  const email = `wrong.${RUN}@example.com`
  const { browser } = await openCodePage()
  await askCode(browser, email)
  const code = telnyx.codeFor(email)
  const wrong = code === '000000' ? '111111' : '000000'
  for (let attempt = 0; attempt < 5; attempt++) {
    const refused = await signIn(browser, email, wrong)
    expect(refused.status()).toBe(400)
  }
  const dead = await signIn(browser, email, code)
  expect(dead.status()).toBe(403)
  expect((await dead.json()).code).toBe('TOO_MANY_ATTEMPTS')
  await browser.dispose()
})

test('one code a minute per address; a code is for signing in only', async () => {
  const email = `wait.${RUN}@example.com`
  const { browser } = await openCodePage()
  expect((await askCode(browser, email)).status()).toBe(200)
  const again = await askCode(browser, email)
  expect(again.status()).toBe(429)
  expect((await again.json()).code).toBe('too_soon')
  const other = await post(browser, '/email-otp/send-verification-otp', {
    email: `other.${RUN}@example.com`,
    type: 'forget-password',
  })
  expect(other.status()).toBe(400)
  await browser.dispose()
})

test('the day’s ledger outlives a restart: with a limit of 3, today’s codes already fill it', async () => {
  await service.dispose()
  await startService({ EMAIL_DAILY_LIMIT: '3' })
  const { browser } = await openCodePage()
  const refused = await askCode(browser, `after.restart.${RUN}@example.com`)
  expect(refused.status()).toBe(429)
  expect((await refused.json()).code).toBe('daily_limit')
  await browser.dispose()
})

test('the daily limit: the last code slot sends the one alert; then codes are refused', async () => {
  // A new day: today's ledger gone, an old day's left behind.
  const today = [...s3.objects.keys()].find((key) =>
    key.includes('/email-ledger/'),
  )
  if (!today) throw new Error('no ledger yet')
  const oldDay = today.replace(/\d{4}-\d{2}-\d{2}$/, '2000-01-01')
  s3.objects.set(oldDay, s3.objects.get(today) as Buffer)
  s3.objects.delete(today)
  telnyx.sent.length = 0
  const { browser } = await openCodePage()
  expect((await askCode(browser, `limit.a.${RUN}@example.com`)).status()).toBe(
    200,
  )
  expect((await askCode(browser, `limit.b.${RUN}@example.com`)).status()).toBe(
    200,
  )
  const alerts = () => telnyx.to(ALERT_TO)
  expect(alerts()).toHaveLength(1)
  expect(alerts()[0].subject).toContain('(3)')
  // The day's first code deleted the old day's ledger: a ledger lasts its day.
  expect(s3.objects.has(oldDay)).toBe(false)

  const refused = await askCode(browser, `limit.c.${RUN}@example.com`)
  expect(refused.status()).toBe(429)
  expect((await refused.json()).code).toBe('daily_limit')
  expect(telnyx.sent).toHaveLength(3)
  expect(alerts()).toHaveLength(1)
  await browser.dispose()
})
