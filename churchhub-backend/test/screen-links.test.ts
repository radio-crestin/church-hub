import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { screenLinkTokenHash } from '../src/screenLinks/screenLinkTokenHash'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * A short screen link (`/<slug>/screen/<id>#g=<token>`) carries no room:
 * the PC (or the phone) that made it keeps where it is reached, by the
 * hash of its token, and the link's device asks for it with the token.
 * Run with `bun test` from churchhub-backend/.
 */
const env = backupEnv({
  SYNC_SECRET: 'test-sync-secret',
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

const bearer = (token: string, init: RequestInit = {}): RequestInit => ({
  ...init,
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
})

const PC_ROOM = `h1${'p'.repeat(43)}`
const PHONE_ROOM = `h1${'f'.repeat(43)}`
const TOKEN = `scr_${'t'.repeat(22)}`
const HOUR = 60 * 60 * 1000

const reach = (overrides: Record<string, unknown> = {}) => ({
  screenId: 3,
  relayUrl: 'https://relay.test/api',
  room: PC_ROOM,
  pcRoom: null,
  expiresAt: Date.now() + 24 * HOUR,
  ...overrides,
})

async function church() {
  return registerChurch(createSyncStore(env), 'Church server', null, {
    id: crypto.randomUUID(),
    name: 'iosif-laptop.local',
  })
}

const keep = async (churchId: string, token: string, body: unknown, linkToken = TOKEN) =>
  call(
    `/sync/churches/${churchId}/screen-links/${await screenLinkTokenHash(linkToken)}`,
    bearer(token, { method: 'PUT', body: JSON.stringify(body) })
  )

const lookUp = (slug: string, token = TOKEN) =>
  call(`/sync/churches/by-slug/${slug}/screen-link`, bearer(token))

/** A phone of the church whose user holds `permissions`. */
async function phoneOf(churchId: string, serverToken: string, permissions: string[]) {
  const store = createSyncStore(env)
  const read = await readChurch(store, churchId)
  const caller = await authenticate(store, read, `Bearer ${serverToken}`)
  const data = { uuid: 'operator', name: 'Operator', roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions }
  await commitChanges(
    store,
    caller,
    [{ type: 'user', uuid: 'operator', op: 'upsert', author: null, baseVersion: 0, data }],
    40,
    read as NonNullable<typeof read>
  )
  return addDevice(store, churchId, { userId: 'operator', name: 'Phone' })
}

test('the PC keeps a link; its device, with the address and the token, finds where to reach it', async () => {
  const { churchId, serverToken } = await church()
  const kept = await keep(churchId, serverToken, reach())
  expect(kept.status).toBe(200)
  expect(await kept.json()).toEqual({ slug: 'iosif-laptop' })

  const found = await lookUp('iosif-laptop')
  expect(found.status).toBe(200)
  const { expiresAt: _, ...where } = reach()
  expect(await found.json()).toMatchObject(where)

  // The token is the key: another token, another church's address, or none at all is refused.
  expect((await lookUp('iosif-laptop', `scr_${'x'.repeat(22)}`)).status).toBe(401)
  expect((await lookUp('iosif-laptop', 'chs_not-a-screen-link')).status).toBe(401)
  expect((await call('/sync/churches/by-slug/iosif-laptop/screen-link')).status).toBe(401)
  const other = await church()
  await keep(other.churchId, other.serverToken, reach(), `scr_${'o'.repeat(22)}`)
  expect((await lookUp('iosif-laptop-2')).status).toBe(401)
})

test('a phone’s link names its own room and the PC’s; the phone needs control of the screens', async () => {
  const { churchId, serverToken } = await church()
  const operator = await phoneOf(churchId, serverToken, ['control_room.control'])
  expect((await keep(churchId, operator.token, reach({ room: PHONE_ROOM, pcRoom: PC_ROOM }))).status).toBe(200)
  expect(await (await lookUp('iosif-laptop')).json()).toMatchObject({ room: PHONE_ROOM, pcRoom: PC_ROOM })

  const singer = await church()
  const onlyViews = await phoneOf(singer.churchId, singer.serverToken, ['songs.view'])
  expect((await keep(singer.churchId, onlyViews.token, reach())).status).toBe(403)
})

test('a revoked or expired link is found no more', async () => {
  const { churchId, serverToken } = await church()
  await keep(churchId, serverToken, reach())
  const hash = await screenLinkTokenHash(TOKEN)
  const revoked = await call(`/sync/churches/${churchId}/screen-links/${hash}`, bearer(serverToken, { method: 'DELETE' }))
  expect(await revoked.json()).toEqual({ removed: true })
  expect((await lookUp('iosif-laptop')).status).toBe(401)

  await keep(churchId, serverToken, reach())
  const store = createSyncStore(env)
  const read = await readChurch(store, churchId)
  const state = read?.state as NonNullable<typeof read>['state']
  // Its expiry passes (as if a day went by).
  state.screenLinks = state.screenLinks?.map((link) => ({ ...link, expiresAt: Date.now() - 1 }))
  const { writeChurch } = await import('../src/sync/state/writeChurch')
  await writeChurch(store, state, read?.etag ?? null)
  expect((await lookUp('iosif-laptop')).status).toBe(401)
})

test('a malformed link is refused', async () => {
  const { churchId, serverToken } = await church()
  for (const body of [
    reach({ screenId: 0 }),
    reach({ relayUrl: 'http://relay.test' }),
    reach({ room: 'short' }),
    reach({ pcRoom: 'short' }),
    reach({ expiresAt: Date.now() - 1 }),
    reach({ expiresAt: Date.now() + 40 * 24 * HOUR }),
  ]) {
    expect((await keep(churchId, serverToken, body)).status).toBe(400)
  }
  const badHash = await call(
    `/sync/churches/${churchId}/screen-links/NOT-A-HASH`,
    bearer(serverToken, { method: 'PUT', body: JSON.stringify(reach()) })
  )
  expect(badHash.status).toBe(400)
})
