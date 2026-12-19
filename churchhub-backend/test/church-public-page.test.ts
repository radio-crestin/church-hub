import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { registerChurch } from '../src/sync/registerChurch'
import { claimLibrary } from '../src/library/libraryOwner'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * A church's public page shows only what it publishes (chosen on its
 * Church page card): its own song libraries and its programs, written by
 * the church PC or a user who may edit users, taken down at once.
 * Run with `bun test` from churchhub-backend/.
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

const json = (token: string, body: unknown): RequestInit => ({
  method: 'PUT',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** An owned church, named "Biserica Emanuel", Arad. */
async function namedChurch() {
  const store = createSyncStore(env)
  const church = await registerChurch(store, 'PC', ALICE)
  const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
  const named = await call(
    `/sync/owner/churches/${church.churchId}/profile`,
    json(ticket, { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' })
  )
  expect(named.status).toBe(200)
  return { store, ...church }
}

const publish = (churchId: string, token: string, body: unknown) =>
  call(`/sync/churches/${churchId}/public-page`, json(token, body))

const page = async () =>
  (await call('/sync/public/churches/emanuel-arad')).json() as Promise<{
    sources: Array<{ sourceId: string; name: string; manifestUrl: string }>
    programs: Array<{ title: string; date: string | null; items: { title: string }[] }>
  }>

const SUNDAY = {
  title: 'Duminică dimineața',
  date: '2026-12-13',
  items: [{ title: 'Rugăciune' }, { title: 'Cântare: Ce mare ești' }],
}

test('nothing is public until the church publishes it', async () => {
  await namedChurch()
  expect(await page()).toMatchObject({ sources: [], programs: [] })
})

test('the church PC publishes its songs and programs; the page shows them', async () => {
  const { churchId, serverToken } = await namedChurch()
  const sourceId = `${churchId}-publicsongs1`
  const saved = await publish(churchId, serverToken, {
    sources: [{ sourceId, name: 'Cântările bisericii' }],
    programs: [SUNDAY],
  })
  expect(saved.status).toBe(200)

  const shown = await page()
  expect(shown.sources).toEqual([
    {
      sourceId,
      name: 'Cântările bisericii',
      manifestUrl: `https://bucket.test/sync/libraries/${sourceId}/manifest.json`,
    },
  ])
  expect(shown.programs).toEqual([SUNDAY])
  // Nothing of the church's private read path.
  expect(JSON.stringify(shown)).not.toContain('churches/')

  // Renaming the church keeps what it published.
  const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
  await call(
    `/sync/owner/churches/${churchId}/profile`,
    json(ticket, { name: 'Emanuel', city: 'Arad', country: 'RO', slug: 'emanuel-arad' })
  )
  expect((await page()).programs).toEqual([SUNDAY])

  // Taking it down is immediate: the next read shows nothing.
  expect((await publish(churchId, serverToken, {})).status).toBe(200)
  expect(await page()).toMatchObject({ sources: [], programs: [] })
})

test('another church’s library, or a malformed program, is refused', async () => {
  const { churchId, serverToken } = await namedChurch()
  const other = await publish(churchId, serverToken, {
    sources: [{ sourceId: 'AAAAAAAAAAAAAAAA-theirs', name: 'Not ours' }],
  })
  expect(other.status).toBe(403)
  const badDate = await publish(churchId, serverToken, {
    programs: [{ ...SUNDAY, date: 'next sunday' }],
  })
  expect(badDate.status).toBe(400)
  const tooMany = await publish(churchId, serverToken, {
    programs: Array.from({ length: 11 }, () => SUNDAY),
  })
  expect(tooMany.status).toBe(400)
})

test('a phone whose user may not edit users can not publish; an unnamed church has no page', async () => {
  const { store, churchId, serverToken } = await namedChurch()
  const caller = await authenticate(store, await readChurch(store, churchId), `Bearer ${serverToken}`)
  const church = await readChurch(store, churchId)
  await commitChanges(
    store,
    caller,
    [
      {
        type: 'user',
        uuid: 'singer',
        op: 'upsert',
        author: null,
        baseVersion: 0,
        data: { uuid: 'singer', name: 'Singer', roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions: ['songs.view'] },
      },
    ],
    40,
    church as NonNullable<typeof church>
  )
  const phone = await addDevice(store, churchId, { userId: 'singer', name: 'Phone' })
  expect((await publish(churchId, phone.token, { programs: [SUNDAY] })).status).toBe(403)

  const guest = await registerChurch(store, 'Guest PC')
  expect((await publish(guest.churchId, guest.serverToken, { programs: [SUNDAY] })).status).toBe(409)
})

test('a current share (lib_…) is published by the church recorded as its owner only', async () => {
  const { store, churchId, serverToken } = await namedChurch()
  const ours = 'lib_0123456789abcdefOURS01'
  const theirs = 'lib_0123456789abcdefTHEIR0'
  await claimLibrary(store, ours, churchId)
  await claimLibrary(store, theirs, 'AAAAAAAAAAAAAAAA')

  const own = await publish(churchId, serverToken, { sources: [{ sourceId: ours, name: 'Ale noastre' }] })
  expect(own.status).toBe(200)
  expect((await page()).sources.map((s) => s.sourceId)).toEqual([ours])

  const other = await publish(churchId, serverToken, { sources: [{ sourceId: theirs, name: 'Not ours' }] })
  expect(other.status).toBe(403)
  const neverWritten = await publish(churchId, serverToken, {
    sources: [{ sourceId: 'lib_0123456789abcdefNONE01', name: 'Nobody’s' }],
  })
  expect(neverWritten.status).toBe(403)
})
