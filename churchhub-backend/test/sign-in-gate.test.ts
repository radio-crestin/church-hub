import { describe, expect, test } from 'bun:test'
import { accountsSecret } from '../src/accounts/accountsSecret'
import { isKnownAddress } from '../src/accounts/email/isKnownAddress'
import { googleRedirectUri } from '../src/accounts/googleCallback'
import { memberPrefix } from '../src/sync/members/memberIndex'
import {
  currentSessionGeneration,
  endWebSessions,
  sessionGenerationAtSignIn,
} from '../src/sync/members/webSessionGeneration'
import { addOwnerMarker } from '../src/sync/owner/ownerIndex'
import { signedInAnswer } from '../src/sync/owner/signInAnswer'
import type { Bindings } from '../src/types'
import { backupEnv } from './support/backupHarness'
import { memoryStore } from './helpers/memoryStore'

/**
 * What sign-in needs to run on production's settings as they are, and who
 * draws on the email codes kept for known addresses. Run with `bun test`
 * from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const ALIAS = 'https://old-api.test'
const LISTENER = 'http://localhost:8788'

describe('production settings', () => {
  test('better-auth takes BETTER_AUTH_SECRET when set, else one derived from SYNC_SECRET, the same every time', async () => {
    const store = memoryStore()
    const set = await accountsSecret({ BETTER_AUTH_SECRET: 'b'.repeat(40) } as Bindings, store)
    expect(set).toBe('b'.repeat(40))
    const derived = await accountsSecret({} as Bindings, store)
    expect(derived).toMatch(/^[0-9a-f]{64}$/)
    expect(derived).not.toContain(store.secret)
    expect(await accountsSecret({} as Bindings, store)).toBe(derived)
  })

  test('Google comes back to the callback registered for each base: the owner’s, the alias’s, the admin listener’s', () => {
    const env = {
      OWNER_REDIRECT_URI: `${HUB}/sync/owner/callback`,
      ADMIN_REDIRECT_URI: `${LISTENER}/admin/callback`,
    } as Bindings
    expect(googleRedirectUri(env, HUB)).toBe(`${HUB}/sync/owner/callback`)
    expect(googleRedirectUri(env, ALIAS)).toBe(`${ALIAS}/sync/owner/callback`)
    expect(googleRedirectUri(env, LISTENER)).toBe(`${LISTENER}/admin/callback`)
  })

  test('a backup grant rides along with a Google sign-in only: cloud backups stay Google accounts', async () => {
    const env = backupEnv()
    const flow = {
      provider: 'google' as const,
      returnUrl: 'http://127.0.0.1:3000/cb',
      nonce: 'n'.repeat(20),
      backupChallenge: 'c'.repeat(43),
      createdAt: Date.now(),
    }
    const grantOf = async (account: Parameters<typeof signedInAnswer>[2]) =>
      new URL(await signedInAnswer(env, flow, account, 'test-sync-secret')).searchParams.get('grant')
    expect(await grantOf({ subject: 'google-sub', email: 'a@example.com', provider: 'google' })).toMatch(/^chbg_/)
    expect(await grantOf({ subject: 'apple:apple-sub', email: 'a@example.com', provider: 'apple' })).toBeNull()
    expect(await grantOf({ subject: 'email:a@example.com', email: 'a@example.com', provider: 'email' })).toBeNull()
  })
})

describe('isKnownAddress', () => {
  test('an owner, or an address that has signed in, is known; a church’s user list alone is not', async () => {
    const store = memoryStore()
    await store.states.put(`${await memberPrefix(store, 'listed@example.com')}church1`, new Uint8Array(), {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
    })
    expect(await isKnownAddress(store, 'listed@example.com')).toBe(false)

    await addOwnerMarker(store, 'owner@example.com', 'church1')
    expect(await isKnownAddress(store, 'owner@example.com')).toBe(true)

    expect(await sessionGenerationAtSignIn(store, 'member@example.com')).toBe(0)
    expect(await isKnownAddress(store, 'member@example.com')).toBe(true)
    await endWebSessions(store, 'member@example.com')
    expect(await sessionGenerationAtSignIn(store, 'member@example.com')).toBe(1)
  })

  test('a deleted account no longer counts as known, while its old sessions stay ended', async () => {
    const store = memoryStore()
    expect(await sessionGenerationAtSignIn(store, 'gone@example.com')).toBe(0)
    await endWebSessions(store, 'gone@example.com', true)
    expect(await isKnownAddress(store, 'gone@example.com')).toBe(false)
    expect(await currentSessionGeneration(store, 'gone@example.com')).toBe(1)
    // Signing up again with the address: known again, in the generation that ended the old sessions.
    expect(await sessionGenerationAtSignIn(store, 'gone@example.com')).toBe(1)
    expect(await isKnownAddress(store, 'gone@example.com')).toBe(true)
  })
})
