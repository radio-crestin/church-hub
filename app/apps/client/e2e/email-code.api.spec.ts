import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { ALERT_TO, EMAIL_FROM, FakeTelnyx } from './helpers/fake-telnyx'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'

/**
 * Signing in with a code sent to one's email, on the self-hosted backend
 * with Telnyx and the bucket stood in for: the backend's code page, a
 * 6-digit code sent from EMAIL_FROM through Telnyx (its key, an
 * idempotency key, the visitor's language), an owner ticket for
 * `email:<address>`; a code dies after 5 tries, and parallel guesses never
 * share one, nor does a request better-auth wouldn't take give them back;
 * one code a minute per address; codes are kept sealed in the bucket, the
 * day's ledger only for its day. With a daily limit of 3 emails, the 1st
 * code takes the last slot anyone may take and the one alert goes to
 * ADMIN_ALERT_EMAIL; a stranger past it is answered as if a code went out,
 * and none does (and is counted as if one did, so asking again is answered
 * alike), while an address a church knows (an owner) still gets the slot
 * kept for it. One network address gets 30 tries in 10 minutes,
 * whatever address its request claims.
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

/** What the page posts to better-auth, from the page's origin, in `lang`, with its flow (as the page sends it). */
function post(
  browser: APIRequestContext,
  path: string,
  data: object,
  lang = 'en',
  page = '',
) {
  const flow = page ? (new URL(page).searchParams.get('flow') ?? '') : ''
  return browser.post(`${service.url}/accounts${path}`, {
    data,
    headers: {
      Origin: service.url,
      'Accept-Language': lang,
      ...(flow && { 'X-Church-Hub-Flow': flow }),
    },
  })
}

const askCode = (browser: APIRequestContext, email: string, lang = 'en') =>
  post(
    browser,
    '/email-otp/send-verification-otp',
    { email, type: 'sign-in' },
    lang,
  )

const signIn = (
  browser: APIRequestContext,
  email: string,
  otp: string,
  page = '',
) => post(browser, '/sign-in/email-otp', { email, otp }, 'en', page)

/** The web app's call that turns a kept session into a ticket. */
const refresh = (browser: APIRequestContext) =>
  browser.post(`${service.url}/sync/member/session/refresh`, {
    headers: { Origin: service.url },
  })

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

test('an email code signs the address in: offered beside Google, its code page under its own CSP, sent through Telnyx, an owner ticket for email:<address>, kept sealed in the bucket', async () => {
  await test.step('the backend offers email beside Google', async () => {
    const response = await fetch(`${service.url}/sync/owner/providers`)
    expect(await response.json()).toEqual({ providers: ['google', 'email'] })
  })
  await test.step('an email sign-in opens the backend’s code page, under its own CSP', async () => {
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
  await test.step('a code sent through Telnyx signs the address in, with an owner ticket for email:<address>', async () => {
    const email = `Code.${RUN}@Example.com`
    const { browser, page } = await openCodePage()
    expect((await askCode(browser, email, 'ro')).status()).toBe(200)

    const [sent] = telnyx.to(email.toLowerCase())
    expect(sent.authorization).toBe(
      `Bearer ${telnyx.serviceEnv.TELNYX_API_KEY}`,
    )
    expect(sent.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(sent.from.email).toBe(EMAIL_FROM)
    expect(sent.subject).toMatch(/^Codul tău Church Hub: \d{6}$/)

    expect(
      (
        await signIn(browser, email, telnyx.codeFor(email.toLowerCase()), page)
      ).status(),
    ).toBe(200)
    const answer = await finish(browser, page)
    expect(answer.get('nonce')).toBe(NONCE)
    expect(ticketAccount(answer.get('ticket') ?? '')).toMatchObject({
      sub: `email:code.${RUN}@example.com`,
      email: `code.${RUN}@example.com`,
    })
    // A sign-in for the church PC (its receiver on localhost) leaves its browser no session.
    expect((await refresh(browser)).status()).toBe(401)
    await browser.dispose()
  })
  await test.step('codes are kept sealed in the bucket, never as written', async () => {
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
})

test('codes are rate-limited: 5 tries a code, parallel guesses sharing none, one a minute per address, for signing in only, a daily limit that outlives a restart, 30 tries per network address', async () => {
  await test.step('a code dies after 5 wrong tries', async () => {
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
    // An address better-auth wouldn't take as written gives no tries back.
    const padded = await askCode(browser, ` ${email}`)
    expect(padded.status()).toBe(400)
    expect((await padded.json()).code).toBe('invalid_email')
    expect((await signIn(browser, email, code)).status()).toBe(403)
    await browser.dispose()
  })
  await test.step('parallel guesses never share a try: 5 of them are checked, then the code is dead', async () => {
    const email = `burst.${RUN}@example.com`
    const { browser } = await openCodePage()
    await askCode(browser, email)
    const code = telnyx.codeFor(email)
    const wrong = code === '000000' ? '111111' : '000000'
    const burst = await Promise.all(
      Array.from({ length: 12 }, () => signIn(browser, email, wrong)),
    )
    const answers = await Promise.all(
      burst.map(async (answer) => ({
        status: answer.status(),
        code: ((await answer.json()) as { code?: string }).code,
      })),
    )
    const checked = answers.filter((answer) => answer.status === 400).length
    expect(checked).toBeGreaterThan(0)
    expect(checked).toBeLessThanOrEqual(5)
    for (const answer of answers.filter((answer) => answer.status !== 400)) {
      expect([
        { status: 429, code: 'busy' },
        { status: 403, code: 'TOO_MANY_ATTEMPTS' },
      ]).toContainEqual(answer)
    }
    for (let attempt = checked; attempt < 5; attempt++) {
      expect((await signIn(browser, email, wrong)).status()).toBe(400)
    }
    const dead = await signIn(browser, email, code)
    expect(dead.status()).toBe(403)
    expect((await dead.json()).code).toBe('TOO_MANY_ATTEMPTS')
    await browser.dispose()
  })
  await test.step('one code a minute per address; a code is for signing in only', async () => {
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
  await test.step('the day’s ledger outlives a restart: with a limit of 3, today’s codes already fill it', async () => {
    await service.dispose()
    await startService({ EMAIL_DAILY_LIMIT: '3' })
    const { browser } = await openCodePage()
    const email = `after.restart.${RUN}@example.com`
    const answered = await askCode(browser, email)
    expect(answered.status()).toBe(200)
    expect(await answered.json()).toEqual({ success: true })
    expect(telnyx.to(email)).toHaveLength(0)
    await browser.dispose()
  })
  await test.step('the daily limit: strangers fill their share and the one alert goes, then get a code sent that never goes; an address a church knows still gets its kept slot', async () => {
    // A new day: today's ledger gone, an old day's left behind.
    const today = [...s3.objects.keys()].find((key) =>
      key.includes('/email-ledger/'),
    )
    if (!today) throw new Error('no ledger yet')
    const oldDay = today.replace(/\d{4}-\d{2}-\d{2}$/, '2000-01-01')
    s3.objects.set(oldDay, s3.objects.get(today) as Buffer)
    s3.objects.delete(today)
    telnyx.sent.length = 0
    const owner = `known.owner.${RUN}@example.com`
    const founded = await fetch(`${service.url}/sync/member/churches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mintOwnerTicket({ sub: `email:${owner}`, email: owner })}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `Email E2E ${RUN}`,
        city: 'Iași',
        country: 'RO',
        userName: 'E2E Elder',
      }),
    })
    expect(founded.status).toBe(201)

    const { browser } = await openCodePage()
    expect(
      (await askCode(browser, `limit.a.${RUN}@example.com`)).status(),
    ).toBe(200)
    const alerts = () => telnyx.to(ALERT_TO)
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0].subject).toContain('daily limit of 3 sign-in codes')
    // The day's first code deleted the old day's ledger: a ledger lasts its day.
    expect(s3.objects.has(oldDay)).toBe(false)

    // Past their share, strangers get the same answer as a code sent; none goes.
    for (const stranger of [
      `limit.b.${RUN}@example.com`,
      `limit.c.${RUN}@example.com`,
    ]) {
      const answered = await askCode(browser, stranger)
      expect(answered.status()).toBe(200)
      expect(await answered.json()).toEqual({ success: true })
    }
    expect((await askCode(browser, owner)).status()).toBe(200)
    expect(telnyx.to(owner)).toHaveLength(1)
    expect(telnyx.sent).toHaveLength(3)
    expect(alerts()).toHaveLength(1)
    // Asking again at once: the same answer for the owner and the stranger.
    for (const address of [owner, `limit.b.${RUN}@example.com`]) {
      const again = await askCode(browser, address)
      expect(again.status(), address).toBe(429)
      expect((await again.json()).code, address).toBe('too_soon')
    }
    await browser.dispose()
  })
  await test.step('one network address gets 30 tries in 10 minutes, whatever address its requests claim', async () => {
    const browser = await request.newContext()
    const claims = (index: number) => ({
      'CF-Connecting-IP': `198.51.100.${index}`,
      'X-Forwarded-For': `203.0.113.${index}`,
    })
    const tryCode = (index: number) =>
      browser.post(`${service.url}/accounts/sign-in/email-otp`, {
        data: { email: `spray.${index}.${RUN}@example.com`, otp: '123456' },
        headers: { Origin: service.url, ...claims(index) },
      })
    for (let index = 0; index < 30; index++) {
      expect((await tryCode(index)).status()).not.toBe(429)
    }
    const limited = await tryCode(30)
    expect(limited.status()).toBe(429)
    await browser.dispose()
  })
})
