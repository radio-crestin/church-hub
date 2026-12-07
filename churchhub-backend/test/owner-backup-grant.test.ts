import { createHash, randomBytes } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createGrant } from '../src/backup/auth/backupTokens'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * One Church Hub Cloud sign-in: the owner's (cloud sync) Google sign-in
 * also hands the PC a cloud backup grant for the same account when the PC
 * asks with a challenge, usable only with the PC's verifier. Released apps
 * ask for none and get none. Run with `bun test` from churchhub-backend/.
 */
const ALICE = { sub: 'google-sub-alice', email: 'Alice@Example.com' }
const SYNC_SECRET = 'test-sync-secret'
const GRANT_LIFETIME_MS = 5 * 60 * 1000

const ownerEnv = (overrides: Partial<Bindings> = {}) =>
  backupEnv({ SYNC_SECRET, ...overrides } as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(ownerEnv())
  harness.install()
})
afterEach(() => harness.restore())

function pkce() {
  const verifier = randomBytes(32).toString('base64url')
  return {
    verifier,
    challenge: createHash('sha256').update(verifier).digest('base64url'),
  }
}

const openSession = (grant: string | null, verifier: string) =>
  harness.json('/backup/session', 'POST', { grant, verifier })

async function grantFor(challenge: string) {
  const { back } = await harness.ownerSignIn(ALICE, challenge)
  expect(back?.searchParams.get('ticket')).toMatch(/^cho_/)
  return back?.searchParams.get('grant') ?? null
}

test('the owner sign-in hands back a backup grant that opens a session for the same account', async () => {
  const { verifier, challenge } = pkce()
  const grant = await grantFor(challenge)
  expect(grant).toMatch(/^chbg_/)

  const opened = await openSession(grant, verifier)
  expect(opened.status).toBe(200)
  const session = (await opened.json()) as { accessToken: string; email: string }
  expect(session.email).toBe('alice@example.com')

  // The same backup account as a backup-only sign-in: the same key, so
  // backups made before the sign-ins were joined are still there.
  const viaOwner = await harness.request('/backup/key', {}, session.accessToken)
  const viaBackup = await harness.signIn(ALICE)
  const direct = await harness.request('/backup/key', {}, viaBackup.accessToken)
  expect(((await viaOwner.json()) as { key: string }).key).toBe(
    ((await direct.json()) as { key: string }).key
  )
})

test('the grant is refused with another verifier', async () => {
  const grant = await grantFor(pkce().challenge)
  expect((await openSession(grant, pkce().verifier)).status).toBe(401)
})

test('the grant is refused once expired', async () => {
  const { verifier, challenge } = pkce()
  const grant = await grantFor(challenge)
  const realNow = Date.now
  Date.now = () => realNow() + GRANT_LIFETIME_MS + 60_000
  try {
    expect((await openSession(grant, verifier)).status).toBe(401)
  } finally {
    Date.now = realNow
  }
})

test('a grant signed with another secret (the sync one) is refused', async () => {
  const { verifier, challenge } = pkce()
  const forged = await createGrant(
    { sub: ALICE.sub, email: 'alice@example.com' },
    challenge,
    SYNC_SECRET
  )
  expect((await openSession(forged, verifier)).status).toBe(401)
})

test('without a challenge (a released app) the callback carries the ticket only', async () => {
  const { back } = await harness.ownerSignIn(ALICE)
  expect(back?.searchParams.get('ticket')).toMatch(/^cho_/)
  expect(back?.searchParams.has('grant')).toBe(false)
})

test('a malformed challenge is refused before Google', async () => {
  const { startStatus } = await harness.ownerSignIn(ALICE, 'short')
  expect(startStatus).toBe(400)
})

test('a backend without cloud backup still signs the owner in, with no grant', async () => {
  harness.env = ownerEnv({ BACKUP_SECRET: '' })
  const { back } = await harness.ownerSignIn(ALICE, pkce().challenge)
  expect(back?.searchParams.get('ticket')).toMatch(/^cho_/)
  expect(back?.searchParams.has('grant')).toBe(false)
})
