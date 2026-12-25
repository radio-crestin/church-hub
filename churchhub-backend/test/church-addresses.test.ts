import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { pcNameSlug } from '../src/churchProfile/pcNameSlug'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * Every church has an address on the web app (`/<slug>/…`): its page's
 * slug once named, else one from its PC's name, unlisted (no page, no
 * search). A device that knows only the address and its token (a short
 * join link) finds its church by it, and reads where the PC answers
 * there. Run with `bun test` from churchhub-backend/.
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

const bearer = (token: string, init: RequestInit = {}): RequestInit => ({
  ...init,
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
})

/** An owned church on a PC called `pcName`. */
const churchOn = (pcName: string) =>
  registerChurch(createSyncStore(env), 'Church server', ALICE, {
    id: crypto.randomUUID(),
    name: pcName,
  })

const deviceOf = async (churchId: string, token: string) =>
  (await call(`/sync/churches/${churchId}/device`, bearer(token))).json() as Promise<{
    church: { name: string | null; slug: string }
    pc?: { room: string; relayUrl: string } | null
  }>

/** A phone of the church, its user `permissions` only. */
async function phoneOf(churchId: string, serverToken: string, permissions: string[]) {
  const store = createSyncStore(env)
  const church = await readChurch(store, churchId)
  const caller = await authenticate(store, church, `Bearer ${serverToken}`)
  const data = { uuid: 'singer', name: 'Singer', roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions }
  await commitChanges(
    store,
    caller,
    [{ type: 'user', uuid: 'singer', op: 'upsert', author: null, baseVersion: 0, data }],
    40,
    church as NonNullable<typeof church>
  )
  return addDevice(store, churchId, { userId: 'singer', name: 'Phone' })
}

const ROOM = `h1${'a'.repeat(43)}`

test('a PC’s name gives the address: its host name alone, or the suffix rule', () => {
  expect(pcNameSlug('iosif-laptop.local')).toBe('iosif-laptop')
  expect(pcNameSlug('Biserica-PC.fritz.box')).toBe('pc')
  expect(pcNameSlug('DESKTOP-4F7GH2K.lan')).toBe('desktop-4f7gh2k')
  expect(pcNameSlug('1234.local')).toBe('')
  expect(pcNameSlug('')).toBe('')
})

test('an unnamed church gets its address from its PC’s name, unlisted', async () => {
  const { churchId, serverToken } = await churchOn('iosif-laptop.local')
  expect((await deviceOf(churchId, serverToken)).church).toEqual({ name: null, slug: 'iosif-laptop' })
  // The same address on every call: it was given once.
  expect((await deviceOf(churchId, serverToken)).church.slug).toBe('iosif-laptop')
  // No page and no search: the PC's name stays among the church's devices.
  expect((await call('/sync/public/churches/iosif-laptop')).status).toBe(404)
  const search = (await (await call('/sync/public/churches?query=iosif')).json()) as { churches: unknown[] }
  expect(search.churches).toEqual([])

  const oneWord = await churchOn('adunare.local')
  expect((await deviceOf(oneWord.churchId, oneWord.serverToken)).church.slug).toBe('adunare-2')
  const digits = await churchOn('1234')
  expect((await deviceOf(digits.churchId, digits.serverToken)).church.slug).toMatch(/^biserica-\d+$/)
  const taken = await churchOn('iosif-laptop.lan')
  expect((await deviceOf(taken.churchId, taken.serverToken)).church.slug).toBe('iosif-laptop-2')
})

test('once named, the church’s page has its name’s slug; the PC’s stays its devices’ alone', async () => {
  const { churchId, serverToken } = await churchOn('sala-mica.local')
  await deviceOf(churchId, serverToken)
  const { ticket } = await createOwnerTicket(ALICE, SYNC_SECRET)
  const named = await call(
    `/sync/owner/churches/${churchId}/profile`,
    bearer(ticket, { method: 'PUT', body: JSON.stringify({ name: 'Biserica Creștină Harul', city: 'Arad', country: 'RO' }) })
  )
  expect(((await named.json()) as { slug: string }).slug).toBe('harul-arad')
  expect((await deviceOf(churchId, serverToken)).church).toEqual({ name: 'Biserica Creștină Harul', slug: 'harul-arad' })
  expect((await call('/sync/public/churches/harul-arad')).status).toBe(200)
  // The old address still leads the church's devices home, never anyone else.
  expect((await call('/sync/churches/by-slug/sala-mica/device', bearer(serverToken))).status).toBe(200)
  expect((await call('/sync/public/churches/sala-mica')).status).toBe(404)
  const search = (await (await call('/sync/public/churches?query=sala')).json()) as { churches: unknown[] }
  expect(search.churches).toEqual([])

  // Named after its PC's address itself, that address becomes its page.
  const other = await churchOn('emanuel-oradea.local')
  await deviceOf(other.churchId, other.serverToken)
  await call(
    `/sync/owner/churches/${other.churchId}/profile`,
    bearer(ticket, { method: 'PUT', body: JSON.stringify({ name: 'Emanuel', city: 'Oradea', country: 'RO', slug: 'emanuel-oradea' }) })
  )
  expect((await call('/sync/public/churches/emanuel-oradea')).status).toBe(200)
})

test('a new device’s token is 128 bits, answered with the church’s address and nothing else', async () => {
  const { churchId, serverToken } = await churchOn('iosif-laptop.local')
  await phoneOf(churchId, serverToken, ['songs.view'])
  const added = await call(
    `/sync/churches/${churchId}/devices`,
    bearer(serverToken, { method: 'POST', body: JSON.stringify({ userId: 'singer', name: 'Phone 2' }) })
  )
  expect(added.status).toBe(201)
  const body = (await added.json()) as Record<string, unknown>
  expect(Object.keys(body).sort()).toEqual(['deviceId', 'slug', 'token'])
  expect(body.token).toMatch(/^chs_[A-Za-z0-9_-]{22}$/)
  expect(body.slug).toBe('iosif-laptop')
})

test('a short join link’s address and token find the church, its device and where it is read', async () => {
  const { churchId, serverToken } = await churchOn('iosif-laptop.local')
  const phone = await phoneOf(churchId, serverToken, ['songs.view'])
  // The address its link names was given when the link was made (POST …/devices).
  await deviceOf(churchId, serverToken)
  const joined = await call('/sync/churches/by-slug/iosif-laptop/device', bearer(phone.token))
  expect(joined.status).toBe(200)
  expect(await joined.json()).toMatchObject({
    churchId,
    readUrl: expect.stringMatching(
      new RegExp(`^https://[^/]+/sync/read/${churchId}/${phone.deviceId}/[0-9a-f]{64}$`)
    ),
    deviceId: phone.deviceId,
    userId: 'singer',
    church: { name: null, slug: 'iosif-laptop' },
  })

  // Another church's address, an unknown one, or a bad token: refused alike.
  const other = await churchOn('alt-pc.local')
  await deviceOf(other.churchId, other.serverToken)
  for (const [slug, token] of [
    ['alt-pc', phone.token],
    ['nu-exista', phone.token],
    ['iosif-laptop', 'chs_wrong'],
    ['../etc', phone.token],
  ]) {
    expect((await call(`/sync/churches/by-slug/${slug}/device`, bearer(token))).status).toBe(401)
  }
})

test('the PC says where it answers; its devices read it instead of their link’s', async () => {
  const { churchId, serverToken } = await churchOn('iosif-laptop.local')
  const phone = await phoneOf(churchId, serverToken, ['songs.view'])
  // A PC that never said (an older version): no word, the link's room stands.
  expect((await deviceOf(churchId, phone.token)).pc).toBeUndefined()

  const put = (token: string, body: unknown) =>
    call(`/sync/churches/${churchId}/pc-room`, bearer(token, { method: 'PUT', body: JSON.stringify(body) }))
  const room = { room: ROOM, relayUrl: 'https://relay.test/api/' }
  const said = await put(serverToken, room)
  expect(said.status).toBe(200)
  // The church's address comes back, for the links the PC makes (/<slug>/watch).
  expect(await said.json()).toEqual({ pc: { room: ROOM, relayUrl: 'https://relay.test/api' }, slug: 'iosif-laptop' })
  expect((await deviceOf(churchId, phone.token)).pc).toEqual({ room: ROOM, relayUrl: 'https://relay.test/api' })
  const joined = await call('/sync/churches/by-slug/iosif-laptop/device', bearer(phone.token))
  expect(((await joined.json()) as { pc: unknown }).pc).toEqual({ room: ROOM, relayUrl: 'https://relay.test/api' })

  // Only the PC says it; a malformed room or relay is refused.
  expect((await put(phone.token, room)).status).toBe(403)
  expect((await put(serverToken, { room: 'x', relayUrl: 'https://relay.test' })).status).toBe(400)
  expect((await put(serverToken, { room: ROOM, relayUrl: 'http://relay.test' })).status).toBe(400)
  // Remote access turned off: the devices hear so.
  expect((await put(serverToken, { room: null })).status).toBe(200)
  expect((await deviceOf(churchId, phone.token)).pc).toBeNull()
})

test('a phone that knows only the PC’s room and its token finds its church by them', async () => {
  const { churchId, serverToken } = await churchOn('iosif-laptop.local')
  const phone = await phoneOf(churchId, serverToken, ['songs.view'])
  const other = await churchOn('alt-pc.local')
  const say = (id: string, token: string, room: string | null) =>
    call(
      `/sync/churches/${id}/pc-room`,
      bearer(token, { method: 'PUT', body: JSON.stringify({ room, relayUrl: 'https://relay.test' }) })
    )
  const find = (token: string, body: unknown) =>
    call('/sync/churches/by-room/device', bearer(token, { method: 'POST', body: JSON.stringify(body) }))

  // Until the PC said its room, nobody is found by it.
  expect((await find(phone.token, { room: ROOM })).status).toBe(401)
  await say(churchId, serverToken, ROOM)
  const found = await find(phone.token, { room: ROOM })
  expect(found.status).toBe(200)
  expect(await found.json()).toMatchObject({
    churchId,
    readUrl: expect.stringContaining(`/sync/read/${churchId}/${phone.deviceId}/`),
    deviceId: phone.deviceId,
    userId: 'singer',
    pc: { room: ROOM, relayUrl: 'https://relay.test' },
  })

  // The room alone opens nothing, nor does another church's token with it.
  expect((await find('chs_wrong', { room: ROOM })).status).toBe(401)
  expect((await find(other.serverToken, { room: ROOM })).status).toBe(401)
  expect((await call('/sync/churches/by-room/device', { method: 'POST', body: JSON.stringify({ room: ROOM }) })).status).toBe(401)
  for (const body of [{}, { room: 'x' }, { room: 12 }, null]) {
    expect((await find(phone.token, body)).status).toBe(400)
  }

  // The PC left that room: the phone that still names it hears the new one.
  const NEXT = `${ROOM.slice(0, -1)}Z`
  await say(churchId, serverToken, NEXT)
  expect(await (await find(phone.token, { room: ROOM })).json()).toMatchObject({ churchId, pc: { room: NEXT } })
  // Remote access off: still its church, opened from the cloud.
  await say(churchId, serverToken, null)
  expect((await find(phone.token, { room: NEXT })).status).toBe(200)

  // Taken back, the invite finds nothing any more.
  const revoked = await call(`/sync/churches/${churchId}/devices/${phone.deviceId}`, bearer(serverToken, { method: 'DELETE' }))
  expect(revoked.status).toBe(200)
  expect((await find(phone.token, { room: ROOM })).status).toBe(401)
})
