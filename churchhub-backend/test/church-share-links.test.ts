import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { libraryKeys } from '../src/library/libraryKeys'
import { claimLibrary } from '../src/library/libraryOwner'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * Share links under a church's page: a shared song names its church's
 * slug (so its page lives at `/<slug>/song/<id>`), and a shared library
 * resolves by slug only when it is that church's and published; a revoked
 * song is gone at once. Run with `bun test` from churchhub-backend/.
 */
const SYNC_SECRET = 'test-sync-secret'
const ALICE = { subject: 'sub-alice', email: 'alice@example.com' }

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

const call = (path: string, init: RequestInit = {}) =>
  app.request(`https://backend.test${path}`, init, env)

const withToken = (method: string, token: string, body?: unknown): RequestInit => ({
  method,
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  ...(body !== undefined && { body: JSON.stringify(body) }),
})

const SONG = { title: 'Ce mare ești', author: null, copyright: null, keyLine: null, slides: [] }

async function church(named: boolean) {
  const store = createSyncStore(env)
  const registered = await registerChurch(store, 'PC', ALICE)
  if (named) {
    const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
    await call(
      `/sync/owner/churches/${registered.churchId}/profile`,
      withToken('PUT', ticket, { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' })
    )
  }
  return { store, ...registered }
}

async function share(churchId: string, token: string) {
  const shared = await call(
    `/sync/churches/${churchId}/song-links/song-1`,
    withToken('PUT', token, SONG)
  )
  return ((await shared.json()) as { linkId: string }).linkId
}

test('a shared song names its church’s slug, and none before the church is named', async () => {
  const guest = await church(false)
  const guestLink = await share(guest.churchId, guest.serverToken)
  expect(((await (await call(`/sync/song-links/${guestLink}`)).json()) as { slug: string | null }).slug).toBeNull()

  const named = await church(true)
  const linkId = await share(named.churchId, named.serverToken)
  const page = await call(`/sync/song-links/${linkId}`)
  expect(((await page.json()) as { slug: string }).slug).toBe('emanuel-arad')

  // Stopping the link takes the page down at once.
  await call(`/sync/churches/${named.churchId}/song-links/song-1`, withToken('DELETE', named.serverToken))
  expect((await call(`/sync/song-links/${linkId}`)).status).toBe(404)
})

test('a library resolves under its own church’s slug only, once published', async () => {
  const { store, churchId } = await church(true)
  const sourceId = `${churchId}-setofsongs1`
  const path = `/sync/public/churches/emanuel-arad/libraries/${sourceId}`
  expect((await call(path)).status).toBe(404)

  await store.bucket.put(libraryKeys.manifest(sourceId), new TextEncoder().encode('{}'), {
    contentType: 'application/json',
    cacheControl: 'no-cache',
  })
  const found = await call(path)
  expect(found.status).toBe(200)
  expect(found.headers.get('Cache-Control')).toBe('no-store')
  expect(await found.json()).toEqual({
    sourceId,
    manifestUrl: `https://bucket.test/sync/libraries/${sourceId}/manifest.json`,
  })
  // Another church's library is never shown under this church's page.
  const other = `/sync/public/churches/emanuel-arad/libraries/AAAAAAAAAAAAAAAA-theirs`
  expect((await call(other)).status).toBe(404)
})

test('a current share (lib_…) resolves under the church recorded as its owner', async () => {
  const { store, churchId } = await church(true)
  const ours = 'lib_0123456789abcdefOURS01'
  const theirs = 'lib_0123456789abcdefTHEIR0'
  await claimLibrary(store, ours, churchId)
  await claimLibrary(store, theirs, 'AAAAAAAAAAAAAAAA')
  for (const sourceId of [ours, theirs]) {
    await store.bucket.put(libraryKeys.manifest(sourceId), new TextEncoder().encode('{}'), {
      contentType: 'application/json',
      cacheControl: 'no-cache',
    })
  }
  const at = (sourceId: string) =>
    call(`/sync/public/churches/emanuel-arad/libraries/${sourceId}`)
  expect((await at(ours)).status).toBe(200)
  expect((await at(theirs)).status).toBe(404)
})
