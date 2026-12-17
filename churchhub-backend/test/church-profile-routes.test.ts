import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * The profile routes as a client calls them: the owner's PUT with a
 * ticket, and the public page anyone reads by slug, rate-limited and
 * never cached. Run with `bun test` from churchhub-backend/.
 */
const SYNC_SECRET = 'test-sync-secret'
const ALICE = { subject: 'sub-alice', email: 'alice@example.com' }

let budget = Number.POSITIVE_INFINITY
const env = backupEnv({
  SYNC_SECRET,
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://bucket.test/sync',
  PUBLIC_RATE_LIMITER: { limit: async () => ({ success: budget-- > 0 }) },
} as unknown as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  budget = Number.POSITIVE_INFINITY
  harness = new BackupHarness(env)
  harness.install()
})
afterEach(() => harness.restore())

const call = (path: string, init: RequestInit = {}) =>
  app.request(`https://backend.test${path}`, init, env)

async function ownedChurch() {
  const { churchId } = await registerChurch(createSyncStore(env), 'PC', ALICE)
  const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
  return { churchId, ticket }
}

const putProfile = (churchId: string, ticket: string, body: unknown) =>
  call(`/sync/owner/churches/${churchId}/profile`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${ticket}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

test('the owner names the church with a ticket; anyone reads its page by slug', async () => {
  const { churchId, ticket } = await ownedChurch()
  const saved = await putProfile(churchId, ticket, {
    name: 'Biserica Emanuel',
    city: 'Arad',
    country: 'ro',
  })
  expect(saved.status).toBe(200)
  expect(await saved.json()).toMatchObject({ slug: 'emanuel-arad', country: 'RO' })

  const page = await call('/sync/public/churches/emanuel-arad')
  expect(page.status).toBe(200)
  expect(page.headers.get('Cache-Control')).toBe('no-store')
  const body = await page.json()
  expect(body).toMatchObject({ name: 'Biserica Emanuel', city: 'Arad' })
  expect(JSON.stringify(body)).not.toContain(churchId)
  // Nothing about the state's objects reaches the public bucket.
  expect(harness.s3.keys().filter((key) => key.startsWith('sync/'))).toEqual([])
})

test('writes need a valid owner ticket and complete fields', async () => {
  const { churchId, ticket } = await ownedChurch()
  expect((await putProfile(churchId, 'cho_forged.00', { name: 'A', city: 'B', country: 'RO' })).status).toBe(401)
  const missingCity = await putProfile(churchId, ticket, { name: 'A', country: 'RO' })
  expect(missingCity.status).toBe(400)
  const reserved = await putProfile(churchId, ticket, { name: 'A', city: 'B', country: 'RO', slug: 'song-key' })
  expect(((await reserved.json()) as { code: string }).code).toBe('reserved_slug')
})

test('public reads past the per-IP budget get 429', async () => {
  budget = 1
  expect((await call('/sync/public/churches/nobody-here')).status).toBe(404)
  expect((await call('/sync/public/churches/nobody-here')).status).toBe(429)
})

test('no church takes an app route as its address', async () => {
  const { churchId, ticket } = await ownedChurch()
  for (const slug of ['custom-page', 'live-translation', 'monitor-badge', 'control-room', 'song-key']) {
    const refused = await putProfile(churchId, ticket, { name: 'A', city: 'B', country: 'RO', slug })
    expect(((await refused.json()) as { code: string }).code).toBe('reserved_slug')
  }
})

test('a device learns its church’s name and address, and follows a new one', async () => {
  const { churchId, serverToken } = await registerChurch(createSyncStore(env), 'PC', ALICE)
  const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
  const device = async () =>
    (await (
      await call(`/sync/churches/${churchId}/device`, {
        headers: { Authorization: `Bearer ${serverToken}` },
      })
    ).json()) as { church: { name: string | null; slug: string | null } }

  // Before it is named, its address comes from its PC's name ("PC": one word).
  expect((await device()).church).toEqual({ name: null, slug: 'pc-2' })
  await putProfile(churchId, ticket, { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' })
  expect((await device()).church).toEqual({ name: 'Biserica Emanuel', slug: 'emanuel-arad' })
  // Renamed with a new address (a rename alone keeps the old one).
  await putProfile(churchId, ticket, { name: 'Biserica Harul', city: 'Arad', country: 'RO', slug: 'biserica-harul-arad' })
  expect((await device()).church).toEqual({ name: 'Biserica Harul', slug: 'biserica-harul-arad' })
})
