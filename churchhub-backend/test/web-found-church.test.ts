import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { setChurchProfile } from '../src/churchProfile/setChurchProfile'
import { authenticate } from '../src/sync/authenticate'
import { loadPermissions } from '../src/sync/loadPermissions'
import { MAX_OWNED_CHURCHES } from '../src/sync/members/foundChurch'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * Someone in no church on the web app: they found one (owned by their
 * Google account, named, with them as its super admin and this browser as
 * their device, guarded like a PC's registration), or look for theirs by
 * name or city among the churches that have a page, to ask to be added.
 * Run with `bun test` from churchhub-backend/.
 */
const SYNC_SECRET = 'test-sync-secret'
const FOUNDER = { subject: 'sub-founder', email: 'founder@example.com' }
const OTHER = { subject: 'sub-other', email: 'other@example.com' }

const env = backupEnv({
  SYNC_SECRET,
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://bucket.test/sync',
} as unknown as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(env)
  harness.install()
})
afterEach(() => harness.restore())

const CHURCH = { name: 'Biserica Harul', city: 'Cluj-Napoca', country: 'RO', userName: 'Pastor Ion' }

async function found(account = FOUNDER, payload: unknown = CHURCH, on: Bindings = env) {
  return app.request(
    'https://backend.test/sync/member/churches',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${(await createOwnerTicket(account, SYNC_SECRET)).ticket}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
    on
  )
}

const search = async (query: string) =>
  (await (await app.request(`https://backend.test/sync/public/churches?query=${encodeURIComponent(query)}`, {}, env)).json()) as {
    churches: { name: string; city: string; country: string; slug: string }[]
  }

test('a founded church is the account’s, named, with the founder as its super admin and this browser as their device', async () => {
  const response = await found()
  expect(response.status).toBe(201)
  const church = (await response.json()) as { churchId: string; slug: string; token: string; userName: string; readUrl: string }
  expect(church.slug).toBe('harul-cluj-napoca')
  expect(church.readUrl).toStartWith(`https://bucket.test/sync/churches/${church.churchId}-`)

  const store = createSyncStore(env)
  const stored = await readChurch(store, church.churchId)
  const state = stored?.state
  expect(state?.owner).toMatchObject({ googleSub: FOUNDER.subject, email: FOUNDER.email })
  expect(state?.profile).toMatchObject({ name: CHURCH.name, city: CHURCH.city, country: 'RO' })
  const founder = state?.users.find((user) => user.email === FOUNDER.email)
  expect(founder).toMatchObject({ name: 'Pastor Ion', isSuperAdmin: true, isActive: true })
  // The browser's device is the founder's, with every permission.
  const who = await authenticate(store, stored, `Bearer ${church.token}`)
  expect(who.userId).toBe(founder?.id)
  expect(loadPermissions(state as never, who)).toBe('all')
  // No PC holds the church server's token: only that device and the server's own.
  expect(state?.devices.filter((d) => d.revokedAt === null).map((d) => d.isServer).sort()).toEqual([false, true])

  // The web sign-in lists it, and a PC signing in with the same account can recover it.
  const listed = await app.request(
    'https://backend.test/sync/member/churches',
    { headers: { Authorization: `Bearer ${(await createOwnerTicket(FOUNDER, SYNC_SECRET)).ticket}` } },
    env
  )
  expect(((await listed.json()) as { churches: { churchId: string; access: string }[] }).churches).toEqual([
    expect.objectContaining({ churchId: church.churchId, access: 'member' }),
  ])
  const owned = await harness.request('/sync/owner/churches', {}, (await createOwnerTicket(FOUNDER, SYNC_SECRET)).ticket)
  expect(JSON.stringify(await owned.json())).toContain(church.churchId)
})

test('founding needs a sign-in, every field, and stays within the guards', async () => {
  const unsigned = await app.request('https://backend.test/sync/member/churches', { method: 'POST', body: '{}' }, env)
  expect(unsigned.status).toBe(401)
  for (const payload of [
    { ...CHURCH, name: '' },
    { ...CHURCH, city: '' },
    { ...CHURCH, country: 'Romania' },
    { ...CHURCH, userName: '' },
    { ...CHURCH, userName: 'x'.repeat(81) },
  ]) {
    expect((await found(FOUNDER, payload)).status).toBe(400)
  }
  // Nothing was registered by the refused ones.
  expect(harness.s3.keys().filter((key) => key.includes('sync-state/'))).toEqual([])

  let calls = 0
  const limited = { ...env, SYNC_RATE_LIMITER: { limit: async () => ({ success: ++calls <= 1 }) } } as unknown as Bindings
  expect((await found(FOUNDER, CHURCH, limited)).status).toBe(201)
  expect((await found(FOUNDER, CHURCH, limited)).status).toBe(429)
})

test('an account founds at most so many churches', async () => {
  const store = createSyncStore(env)
  for (let n = 0; n < MAX_OWNED_CHURCHES; n++) await registerChurch(store, `PC ${n}`, OTHER)
  const refused = await found(OTHER)
  expect(refused.status).toBe(409)
  expect(((await refused.json()) as { code: string }).code).toBe('too_many_churches')
})

test('a church is found by words of its name or city, only what its page shows', async () => {
  await found()
  const store = createSyncStore(env)
  const other = await registerChurch(store, 'PC', OTHER)
  await setChurchProfile(store, other.churchId, OTHER, { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' })
  // A church nobody named has no page, and no search finds it.
  await registerChurch(store, 'Biserica Ascunsă', OTHER)

  expect((await search('harul')).churches).toEqual([
    { name: 'Biserica Harul', city: 'Cluj-Napoca', country: 'RO', slug: 'harul-cluj-napoca' },
  ])
  // The words every church's name has are left out of the search too.
  expect((await search('Biserica Creștină Harul')).churches.map((c) => c.slug)).toEqual(['harul-cluj-napoca'])
  expect((await search('Emanuel Arad')).churches.map((c) => c.slug)).toEqual(['emanuel-arad'])
  expect((await search('ascunsa')).churches).toEqual([])
  // Too short to search.
  expect((await search('bi')).churches).toEqual([])
  const body = JSON.stringify(await search('biserica'))
  expect(body).not.toContain(other.churchId)
})
