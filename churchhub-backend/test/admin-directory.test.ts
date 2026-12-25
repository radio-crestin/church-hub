import { afterEach, beforeEach, expect, test } from 'bun:test'
import { setChurchProfile } from '../src/churchProfile/setChurchProfile'
import { requestStorage } from '../src/churchVideos/requestStorage'
import { createSubmission } from '../src/library/createSubmission'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * The admin panel's directory (read only): every church and shared
 * library on the service, a page at a time, and the overview's counts;
 * only for a signed-in admin of the allowlist, every call audited. Run
 * with `bun test` from churchhub-backend/.
 */
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const USER = { sub: 'google-sub-user', email: 'user@example.com' }
const OWNER = { subject: 'sub-owner', email: 'owner@example.com' }

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      SYNC_SECRET: 'test-sync-secret',
      SIGNALING_KV: memoryKv() as unknown as KVNamespace,
      S3_ENDPOINT: 'https://s3.test',
      S3_BUCKET: 'sync',
      S3_STATE_BUCKET: 'sync-states',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: 'test-access-key',
      S3_SECRET_ACCESS_KEY: 'test-secret-key',
      S3_PUBLIC_URL: 'https://public.test/sync',
    } as unknown as Partial<Bindings>)
  )
  harness.install()
})
afterEach(() => harness.restore())

const store = () => createSyncStore(harness.env)

async function signedInAdmin() {
  const { cookie } = await harness.adminSignIn(ADMIN)
  return { cookie }
}

async function read<T>(path: string, admin: { cookie: string | null }) {
  const response = await harness.adminApi(path, admin)
  return { status: response.status, body: (await response.json()) as T }
}

/** A church named `name`, with a profile in `city`; its id. */
async function church(name: string, city: string) {
  const { churchId } = await registerChurch(store(), `${name} PC`, OWNER)
  await setChurchProfile(store(), churchId, OWNER, { name, city, country: 'RO' })
  return churchId
}

async function publishLibrary(sourceId: string, name: string) {
  const manifest = { format: 'church-hub-song-bundle', version: 3, sourceId, checksum: 'x', name, listed: true, songCount: 4, songs: [], shards: [] }
  await store().bucket.put(`libraries/${sourceId}/manifest.json`, new TextEncoder().encode(JSON.stringify(manifest)), {
    contentType: 'application/json',
    cacheControl: 'no-store',
  })
}

test('signed out or not an admin: 403 on every directory call', async () => {
  const user = await harness.adminSignIn(USER)
  for (const cookie of [null, user.cookie, '__Secure-chadmin=forged']) {
    for (const path of ['/directory/churches', '/directory/libraries', '/directory/overview', '/directory/storage-requests']) {
      const response = await harness.adminApi(path, { cookie })
      expect(`${path} ${response.status}`).toBe(`${path} 403`)
      expect(((await response.json()) as { code: string }).code).toBe('forbidden')
    }
  }
})

test('an admin lists every church, searchable by name or place', async () => {
  const harul = await church('Biserica Harul', 'Cluj')
  const speranta = await church('Biserica Speranța', 'Oradea')
  const admin = await signedInAdmin()

  const all = await read<{ churches: { churchId: string; name: string; city: string }[]; nextCursor: string | null }>(
    '/directory/churches',
    admin
  )
  expect(all.status).toBe(200)
  expect(all.body.nextCursor).toBeNull()
  expect(all.body.churches.map((c) => c.churchId).sort()).toEqual([harul, speranta].sort())

  const found = await read<{ churches: { name: string }[] }>('/directory/churches?query=sperant', admin)
  expect(found.body.churches.map((c) => c.name)).toEqual(['Biserica Speranța'])
  const byCity = await read<{ churches: { name: string }[] }>('/directory/churches?query=CLUJ', admin)
  expect(byCity.body.churches.map((c) => c.name)).toEqual(['Biserica Harul'])
})

test('an admin lists every shared library, after the ones Church Hub offers every app', async () => {
  await publishLibrary('church-hub', 'Church Hub Library')
  // One of ours published here too: as published, and not twice.
  await publishLibrary('bcev-baicoi', 'BCEV Băicoi (published)')
  const listed = await read<{ libraries: { sourceId: string; name: string; songCount: number }[]; nextCursor: string | null }>(
    '/directory/libraries',
    await signedInAdmin()
  )
  expect(listed.status).toBe(200)
  expect(listed.body.nextCursor).toBeNull()
  expect(listed.body.libraries.map(({ sourceId, name, songCount }) => ({ sourceId, name, songCount }))).toEqual([
    { sourceId: 'resurse-crestine', name: 'Resurse Creștine', songCount: 25967 },
    { sourceId: 'bcev-baicoi', name: 'BCEV Băicoi (published)', songCount: 4 },
    { sourceId: 'cantari-crestine', name: 'Cântări Creștine', songCount: 31410 },
    { sourceId: 'church-hub', name: 'Church Hub Library', songCount: 4 },
  ])
})

test('a malformed cursor is refused', async () => {
  const admin = await signedInAdmin()
  for (const path of ['/directory/churches', '/directory/libraries']) {
    for (const cursor of ['../x', 'a b', 'x'.repeat(129)]) {
      const response = await harness.adminApi(`${path}?cursor=${encodeURIComponent(cursor)}`, admin)
      expect(`${path} ${response.status}`).toBe(`${path} 400`)
    }
  }
})

test('the overview counts churches, accounts, the queue and featured sources, with the newest audit entries', async () => {
  await church('Biserica Harul', 'Cluj')
  await harness.signIn(USER)
  await createSubmission(store().states, {
    songs: [{ title: 'Holy', xml: '<song><title>Holy</title><lyrics>[V1]\n Holy</lyrics></song>', sourceSongId: null }],
    churchName: 'Biserica Harul',
    note: null,
  })
  const admin = await signedInAdmin()
  const overview = await read<{
    churches: { count: number; more: boolean }
    accounts: number
    submissionsWaiting: number
    featuredSources: number
    recentAudit: { action: string }[]
  }>('/directory/overview', admin)
  expect(overview.status).toBe(200)
  expect(overview.body.churches).toEqual({ count: 1, more: false })
  expect(overview.body.accounts).toBe(1)
  expect(overview.body.submissionsWaiting).toBe(1)
  expect(overview.body.featuredSources).toBe(0)
  expect(overview.body.recentAudit.map((entry) => entry.action)).toContain('sign_in')
  expect(overview.body.recentAudit.length).toBeLessThanOrEqual(10)
})

test('an admin sees who asked for storage and marks the request done, in the audit log', async () => {
  const churchId = await church('Biserica Harul', 'Cluj')
  await church('Biserica Speranța', 'Arad')
  const { state } = (await readChurch(store(), churchId))!
  await requestStorage(store(), state, null, { contact: 'ana@example.com', note: '<b>Two services</b>' })

  const { cookie } = await signedInAdmin()
  const { csrfToken: csrf } = (await read<{ csrfToken: string }>('/session', { cookie })).body
  const admin = { cookie, csrf }
  const list = () => read<{ requests: object[] }>('/directory/storage-requests', admin)
  expect((await list()).body.requests).toMatchObject([
    { churchId, church: 'Biserica Harul', contact: 'ana@example.com', note: '<b>Two services</b>', doneAt: null },
  ])

  const path = `/churches/${churchId}/storage-request`
  const noCsrf = await harness.adminApi(path, { method: 'PUT', body: { done: true }, cookie })
  expect(noCsrf.status).toBe(403)
  expect((await harness.adminApi(path, { method: 'PUT', body: { done: true }, ...admin })).status).toBe(200)
  expect((await list()).body.requests).toEqual([])
  const { body } = await read<{ entries: { action: string; target: string | null; status: number }[] }>('/audit?limit=20', admin)
  expect(body.entries).toContainEqual(
    expect.objectContaining({ action: `PUT /admin/api${path}`, target: churchId, status: 200 })
  )
})
