import { afterEach, beforeEach, expect, test } from 'bun:test'
import { readAudit } from '../src/admin/auditLog'
import { readBackupSettings } from '../src/backup/backupSettings'
import { createBackupBucket } from '../src/backup/storage/createBackupBucket'
import { setChurchProfile } from '../src/churchProfile/setChurchProfile'
import app from '../src/index'
import { claimLibrary } from '../src/library/libraryOwner'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { loadPermissions } from '../src/sync/loadPermissions'
import { DIRECTORY_PAGE_SIZE } from '../src/sync/members/listChurchDirectory'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { SyncStore } from '../src/sync/state/ChurchState'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'

/**
 * A Church Hub super admin on the web app (the admin panel's allowlist):
 * signed in like any user, they list every church on the service (their
 * own first, the rest a page at a time, searchable) and every shared
 * library, and open any church as its super admin; each such opening is in
 * the admin audit log and the device is named after the admin. Everyone
 * else still sees only their own churches. Run with `bun test` from
 * churchhub-backend/.
 */
const SYNC_SECRET = 'test-sync-secret'
const ADMIN = { googleSub: 'sub-admin', email: 'admin@example.com' }
const ADMIN_BY_SUB = { googleSub: 'sub-admin-2', email: 'second@example.com' }
const OWNER = { googleSub: 'sub-owner', email: 'owner@example.com' }
const MEMBER = { googleSub: 'sub-member', email: 'singer@example.com' }

const s3Env = {
  SYNC_SECRET,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://bucket.test/sync',
  ADMIN_EMAILS: ` ${ADMIN.email.toUpperCase()} `,
  ADMIN_GOOGLE_SUBS: ADMIN_BY_SUB.googleSub,
}
const env = backupEnv(s3Env as unknown as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(env)
  harness.install()
})
afterEach(() => harness.restore())

type Account = typeof ADMIN
const as = async (account: Account, path: string, method = 'GET', on: Bindings = env) =>
  app.request(
    `https://backend.test${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${(await createOwnerTicket(account, SYNC_SECRET)).ticket}` },
    },
    on
  )
const body = async <T>(response: Response | Promise<Response>) =>
  (await (await response).json()) as T

interface Listed {
  email: string
  superAdmin: boolean
  nextCursor: string | null
  churches: { churchId: string; name: string; access: string; userName: string | null; city: string | null; userCount: number; deviceCount: number; createdAt: number; updatedAt: number }[]
}

const user = (uuid: string, data: Record<string, unknown>) => ({
  type: 'user' as const,
  uuid,
  op: 'upsert' as const,
  author: null,
  baseVersion: 0,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions: ['songs.view'], ...data },
})

/** A church with an owner, a super admin and a singer (by email). */
async function church(
  store: SyncStore,
  name: string,
  users = [user('Admin', { isSuperAdmin: 1, permissions: [] }), user('Singer', { email: MEMBER.email })]
) {
  const registered = await registerChurch(store, name, OWNER)
  const current = await readChurch(store, registered.churchId)
  const caller = await authenticate(store, current, `Bearer ${registered.serverToken}`)
  await commitChanges(store, caller, users, 40, current as NonNullable<typeof current>)
  return registered.churchId
}

const auditBucket = () => createBackupBucket(readBackupSettings(env).bucket)

test('a user still sees only their churches and is refused the others and the libraries', async () => {
  const store = createSyncStore(env)
  const theirs = await church(store, 'Theirs')
  const other = await church(store, 'Other', [user('Admin', { isSuperAdmin: 1 })])

  const listed = await body<Listed>(as(MEMBER, '/sync/member/churches?query=x&cursor=abc'))
  expect(listed.superAdmin).toBe(false)
  expect(listed.nextCursor).toBeNull()
  expect(listed.churches.map((c) => [c.churchId, c.access])).toEqual([[theirs, 'member']])

  const refused = await as(MEMBER, `/sync/member/churches/${other}/devices`, 'POST')
  expect(refused.status).toBe(403)
  expect((await body<{ code: string }>(refused)).code).toBe('not_member')
  expect((await as(MEMBER, '/sync/member/churches/no-such-church/devices', 'POST')).status).toBe(403)
  expect((await as(MEMBER, '/sync/member/libraries')).status).toBe(403)
  expect(await readAudit(auditBucket(), 10)).toEqual([])
})

test('a super admin lists every church, their own first, with what the list shows', async () => {
  const store = createSyncStore(env)
  const others = [await church(store, 'Zion'), await church(store, 'Bethel')]
  const own = await church(store, 'Own', [user('Me', { isSuperAdmin: 1, email: ADMIN.email })])
  await setChurchProfile(store, others[0], OWNER, { name: 'Biserica Învierea', city: 'Arad', country: 'RO' })

  const listed = await body<Listed>(as(ADMIN, '/sync/member/churches'))
  expect(listed).toMatchObject({ email: ADMIN.email, superAdmin: true, nextCursor: null })
  expect(listed.churches[0]).toMatchObject({ churchId: own, access: 'member', userName: 'Me' })
  expect(listed.churches.slice(1).map((c) => c.churchId).sort()).toEqual([...others].sort())
  const named = listed.churches.find((c) => c.churchId === others[0])
  expect(named).toMatchObject({
    name: 'Biserica Învierea',
    city: 'Arad',
    access: 'admin',
    userName: 'Admin',
    userCount: 2,
    deviceCount: 0,
  })
  expect(named?.createdAt).toBeGreaterThan(0)
  expect(named?.updatedAt).toBeGreaterThanOrEqual(named?.createdAt ?? 0)

  // The allowlist by Google id works the same.
  expect((await body<Listed>(as(ADMIN_BY_SUB, '/sync/member/churches'))).churches).toHaveLength(3)
})

test('the list is searched without diacritics, by place or a user’s email', async () => {
  const store = createSyncStore(env)
  const arad = await church(store, 'PC Arad')
  await setChurchProfile(store, arad, OWNER, { name: 'Biserica Învierea', city: 'Arad', country: 'RO' })
  const lone = await church(store, 'PC Cluj', [user('Admin', { isSuperAdmin: 1, email: 'pastor@cluj.example' })])
  const search = async (query: string) =>
    (await body<Listed>(as(ADMIN, `/sync/member/churches?query=${encodeURIComponent(query)}`))).churches.map(
      (c) => c.churchId
    )
  expect(await search('invierea')).toEqual([arad])
  expect(await search('ARAD')).toEqual([arad])
  expect(await search('pastor@cluj')).toEqual([lone])
  expect(await search('nothing like it')).toEqual([])
})

test('every church is reached a page at a time', async () => {
  const store = createSyncStore(env)
  const ids = new Set<string>()
  for (let n = 0; n < DIRECTORY_PAGE_SIZE + 3; n++) ids.add(await church(store, `PC ${n}`, []))
  const first = await body<Listed>(as(ADMIN, '/sync/member/churches'))
  expect(first.churches).toHaveLength(DIRECTORY_PAGE_SIZE)
  expect(first.nextCursor).toBeTruthy()
  const second = await body<Listed>(
    as(ADMIN, `/sync/member/churches?cursor=${first.nextCursor}`)
  )
  expect(second.nextCursor).toBeNull()
  expect(new Set([...first.churches, ...second.churches].map((c) => c.churchId))).toEqual(ids)
  expect((await as(ADMIN, '/sync/member/churches?cursor=../x')).status).toBe(400)
})

test('a super admin opens any church as its super admin, audited and named after them', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Elsewhere')
  const opened = await as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')
  expect(opened.status).toBe(201)
  const device = await body<{ deviceId: string; token: string; userName: string; access: string }>(opened)
  expect(device).toMatchObject({ userName: 'Admin', access: 'admin' })

  const state = await readChurch(store, churchId)
  const who = await authenticate(store, state, `Bearer ${device.token}`)
  expect(loadPermissions(state?.state as never, who)).toBe('all')
  expect(state?.state.devices.find((d) => d.id === device.deviceId)?.name).toBe(
    `Church Hub admin — ${ADMIN.email}`
  )

  const [entry] = await readAudit(auditBucket(), 10)
  expect(entry).toMatchObject({
    admin: ADMIN.email,
    action: 'open_church',
    target: churchId,
    status: 201,
    after: { deviceId: device.deviceId, userName: 'Admin' },
  })
})

test('an opening that can’t be audited doesn’t stand', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Elsewhere')
  const devices = async () =>
    (await readChurch(store, churchId))?.state.devices.filter((d) => !d.isServer && d.revokedAt === null) ?? []

  // No audit log configured: refused before any device is made.
  const { BACKUP_SECRET: _, ...noAudit } = env
  const unconfigured = await as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST', noAudit as Bindings)
  expect(unconfigured.status).toBe(503)
  expect(await devices()).toEqual([])

  // The log refuses the write: the device made for it is revoked.
  harness.fault = (url) => (url.includes('/backups/admin/audit/') ? new Error('audit down') : null)
  expect((await as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')).status).toBe(500)
  harness.fault = null
  expect(await devices()).toEqual([])
})

test('a church with no active super admin can’t be opened by an admin', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'No admin', [user('Singer', {})])
  const refused = await as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')
  expect(refused.status).toBe(409)
  expect((await body<{ code: string }>(refused)).code).toBe('no_super_admin')
  expect((await as(ADMIN, '/sync/member/churches/nochurch0000000/devices', 'POST')).status).toBe(404)
})

test('a super admin lists every shared library, listed or not, with its church', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Sharing PC')
  await setChurchProfile(store, churchId, OWNER, { name: 'Biserica Harul', city: 'Cluj', country: 'RO' })
  const publish = async (sourceId: string, manifest: Record<string, unknown>) => {
    const json = { format: 'church-hub-song-bundle', version: 3, sourceId, checksum: 'x', songs: [{ id: 'a', path: 'p' }], shards: [], ...manifest }
    await store.bucket.put(`libraries/${sourceId}/manifest.json`, new TextEncoder().encode(JSON.stringify(json)), {
      contentType: 'application/json',
      cacheControl: 'no-store',
    })
    await store.bucket.put(`libraries/${sourceId}/shards/abc.json.gz`, new Uint8Array([1]), {
      contentType: 'application/gzip',
      cacheControl: 'no-store',
    })
  }
  const unlisted = `lib_${'a'.repeat(22)}`
  await publish(unlisted, { name: 'Cântări de seară', listed: false, songCount: 12, updatedAt: '2026-12-01T10:00:00.000Z' })
  await claimLibrary(store, unlisted, churchId)
  await publish('church-hub', { name: 'Church Hub Library', listed: true, songCount: 3, publisher: 'Church Hub' })

  const listed = await body<{ libraries: unknown[]; nextCursor: string | null }>(as(ADMIN, '/sync/member/libraries'))
  expect(listed.nextCursor).toBeNull()
  expect(listed.libraries).toEqual([
    { sourceId: 'church-hub', name: 'Church Hub Library', publisher: 'Church Hub', listed: true, songCount: 3, updatedAt: null, churchId: null, churchName: null },
    { sourceId: unlisted, name: 'Cântări de seară', publisher: null, listed: false, songCount: 12, updatedAt: '2026-12-01T10:00:00.000Z', churchId, churchName: 'Biserica Harul' },
  ])
})
