import { expect, test } from '@playwright/test'

import { FakeApple, type TokenFault } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * Sign in with Apple, beside Google, on the self-hosted backend with Apple,
 * Google and the bucket stood in for. Apple's form post comes back to the
 * client like Google's answer, with an owner ticket for `apple:<sub>`; a
 * token Apple didn't sign for this sign-in is refused; an Apple account is
 * never a super admin; released apps, which name no provider, still get
 * Google; a backend without Apple's settings offers Google alone.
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

/** A whole Apple sign-in, as a browser would follow it: the client's answer (query on loopback, else fragment). */
async function appleSignIn(returnUrl = RETURN): Promise<URLSearchParams> {
  const start = await fetch(startUrl({ provider: 'apple', returnUrl }), {
    redirect: 'manual',
  })
  expect(start.status).toBe(302)
  const { action, fields } = apple.answer(start.headers.get('location') ?? '')
  const back = await fetch(action, {
    method: 'POST',
    body: fields,
    redirect: 'manual',
  })
  expect(back.status).toBe(303)
  const answer = new URL(back.headers.get('location') ?? '')
  return answer.hash
    ? new URLSearchParams(answer.hash.slice(1))
    : answer.searchParams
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

test('the backend offers Apple first, then Google', async () => {
  const response = await fetch(`${service.url}/sync/owner/providers`)
  expect(await response.json()).toEqual({ providers: ['apple', 'google'] })
})

test('Apple’s authorization asks for the email only, answered by a form post', async () => {
  const start = await fetch(startUrl({ provider: 'apple' }), {
    redirect: 'manual',
  })
  const authorize = new URL(start.headers.get('location') ?? '')
  expect(authorize.origin).toBe(apple.url)
  expect(Object.fromEntries(authorize.searchParams)).toMatchObject({
    client_id: apple.serviceEnv.APPLE_SERVICES_ID,
    redirect_uri: `${service.url}/sync/apple/callback`,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'email',
  })
  expect(authorize.searchParams.get('nonce')).toBeTruthy()
  expect(authorize.searchParams.get('state')).not.toContain(RETURN)
})

test('an Apple sign-in hands back an owner ticket for apple:<sub>, which founds and lists its church', async () => {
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

test('a Google account with the same email opens the same church, but doesn’t own it', async () => {
  google.account = {
    sub: 'google-same-email',
    email: 'apple.founder@example.com',
  }
  const start = await fetch(startUrl({}), { redirect: 'manual' })
  expect(new URL(start.headers.get('location') ?? '').origin).toBe(google.url)
  const toCallback = await fetch(start.headers.get('location') ?? '', {
    redirect: 'manual',
  })
  const back = await fetch(toCallback.headers.get('location') ?? '', {
    redirect: 'manual',
  })
  const ticket =
    new URL(back.headers.get('location') ?? '').searchParams.get('ticket') ?? ''
  expect(ticketAccount(ticket).sub).toBe('google-same-email')
  const listed = await fetch(`${service.url}/sync/member/churches`, {
    headers: { Authorization: `Bearer ${ticket}` },
  })
  const { churches } = (await listed.json()) as {
    churches: { isOwner: boolean }[]
  }
  expect(churches).toEqual([expect.objectContaining({ isOwner: false })])
})

test('a web page gets the answer in its fragment, and an Apple account never an admin ticket', async () => {
  apple.account = {
    sub: '000123.e2eapple.admin',
    email: 'apple.member@example.com',
  }
  const answer = await appleSignIn('http://127.0.0.1:9/login')
  expect(answer.get('ticket')).toMatch(/^cho_/)
  expect(answer.get('adminTicket')).toBeNull()
})

for (const fault of [
  'wrongAudience',
  'wrongNonce',
  'wrongIssuer',
  'expired',
  'unverifiedEmail',
  'otherKey',
] as TokenFault[]) {
  test(`an identity token Apple didn’t issue for this sign-in is refused: ${fault}`, async () => {
    apple.fault = fault
    const answer = await appleSignIn()
    expect(answer.get('error')).toBe('unverified_account')
    expect(answer.get('ticket')).toBeNull()
  })
}

test('cancelling at Apple comes back as Google’s cancel', async () => {
  const start = await fetch(startUrl({ provider: 'apple' }), {
    redirect: 'manual',
  })
  const { action, fields } = apple.answer(start.headers.get('location') ?? '')
  const cancelled = new URLSearchParams({
    state: fields.get('state') ?? '',
    error: 'user_cancelled_authorize',
  })
  const back = await fetch(action, {
    method: 'POST',
    body: cancelled,
    redirect: 'manual',
  })
  const answer = new URL(back.headers.get('location') ?? '').searchParams
  expect(answer.get('error')).toBe('access_denied')
  expect(answer.get('ticket')).toBeNull()
})

test('a forged state, or a Google state posted to Apple’s callback, is refused', async () => {
  const forged = await fetch(`${service.url}/sync/apple/callback`, {
    method: 'POST',
    body: new URLSearchParams({ code: 'x', state: 'not-a-sealed-state' }),
    redirect: 'manual',
  })
  expect(forged.status).toBe(400)
  const google = await fetch(startUrl({}), { redirect: 'manual' })
  const googleState =
    new URL(google.headers.get('location') ?? '').searchParams.get('state') ??
    ''
  const swapped = await fetch(`${service.url}/sync/apple/callback`, {
    method: 'POST',
    body: new URLSearchParams({ code: 'x', state: googleState }),
    redirect: 'manual',
  })
  expect(swapped.status).toBe(400)
})

test('an unknown provider, or an address outside the allowlist, is refused', async () => {
  expect(
    (await fetch(startUrl({ provider: 'github' }), { redirect: 'manual' }))
      .status,
  ).toBe(400)
  const elsewhere = startUrl({
    provider: 'apple',
    returnUrl: 'https://evil.example.com/login',
  })
  expect((await fetch(elsewhere, { redirect: 'manual' })).status).toBe(400)
})

test('without Apple’s settings the backend offers Google alone, and Apple answers 503', async () => {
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
