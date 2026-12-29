import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test'
import { type AuditEntry, appendAudit, readAudit } from '../src/admin/auditLog'
import { readBackupSettings } from '../src/backup/backupSettings'
import { createBackupBucket } from '../src/backup/storage/createBackupBucket'
import { setChurchProfile } from '../src/churchProfile/setChurchProfile'
import app from '../src/index'
import { claimLibrary } from '../src/library/libraryOwner'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { loadPermissions } from '../src/sync/loadPermissions'
import { DIRECTORY_PAGE_SIZE } from '../src/sync/members/listChurchDirectory'
import { sweepAdminDevices } from '../src/sync/members/sweepAdminDevices'
import { createTicket, type TicketKind } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { SyncStore } from '../src/sync/state/ChurchState'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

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
const ADMIN = { subject: 'sub-admin', email: 'admin@example.com' }
const ADMIN_BY_SUB = { subject: 'sub-admin-2', email: 'second@example.com' }
const OWNER = { subject: 'sub-owner', email: 'owner@example.com' }
const MEMBER = { subject: 'sub-member', email: 'singer@example.com' }
const ADMINS = [ADMIN, ADMIN_BY_SUB]
const WEB = 'https://hub.test'

const s3Env = {
  SYNC_SECRET,
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://bucket.test/sync',
  ALLOWED_ORIGINS: WEB,
  ADMIN_PUBLIC_BASE: 'https://api.test',
  ADMIN_EMAILS: ` ${ADMIN.email.toUpperCase()} `,
  ADMIN_GOOGLE_SUBS: ADMIN_BY_SUB.subject,
}
const env = backupEnv(s3Env as unknown as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(env)
  harness.install()
})
afterEach(() => harness.restore())

type Account = typeof ADMIN
/** A call with the account's ticket: an admin ticket for the allowlisted ones, as the web sign-in gives them. */
const as = async (account: Account, path: string, method = 'GET', on: Bindings = env) =>
  call(account, ADMINS.includes(account) ? 'admin' : 'owner', path, method, on)
const call = async (account: Account, kind: TicketKind, path: string, method = 'GET', on: Bindings = env) =>
  app.request(
    `https://backend.test${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${(await createTicket(kind, account, SYNC_SECRET)).ticket}` },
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
  const who = await authenticate(store, state, `Bearer ${device.token}`, () => true)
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
  const ours = { publisher: 'Church Hub', listed: true, updatedAt: null, churchId: null, churchName: null }
  expect(listed.libraries).toEqual([
    { sourceId: 'resurse-crestine', name: 'Resurse Creștine', songCount: 25967, ...ours },
    { sourceId: 'bcev-baicoi', name: 'BCEV Băicoi', songCount: 2198, ...ours },
    { sourceId: 'cantari-crestine', name: 'Cântări Creștine', songCount: 31410, ...ours },
    { sourceId: 'church-hub', name: 'Church Hub Library', publisher: 'Church Hub', listed: true, songCount: 3, updatedAt: null, churchId: null, churchName: null },
    { sourceId: unlisted, name: 'Cântări de seară', publisher: null, listed: false, songCount: 12, updatedAt: '2026-12-01T10:00:00.000Z', churchId, churchName: 'Biserica Harul' },
  ])
})

test('only the web app’s sign-in page gets an admin ticket, and only for an admin', async () => {
  const signIn = async (account: { sub: string; email: string }, returnUrl?: string) => {
    const { back } = await harness.ownerSignIn(account, undefined, returnUrl)
    return new URLSearchParams(back?.hash.slice(1) || back?.search)
  }
  const admin = { sub: ADMIN.subject, email: ADMIN.email }
  expect((await signIn(admin, `${WEB}/login`)).get('adminTicket')).toMatch(/^cha_/)
  // The PC's own receiver, another web page, or an account off the list: none.
  expect((await signIn(admin)).get('adminTicket')).toBeNull()
  expect((await signIn(admin, `${WEB}/some-church`)).get('adminTicket')).toBeNull()
  expect((await signIn({ sub: MEMBER.subject, email: MEMBER.email }, `${WEB}/login`)).get('adminTicket')).toBeNull()
})

test('an admin’s owner ticket is only a member’s; an admin ticket stops when the account leaves the list', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Elsewhere')
  const asOwner = await body<Listed>(call(ADMIN, 'owner', '/sync/member/churches'))
  expect(asOwner).toMatchObject({ superAdmin: false, churches: [], adminPanelUrl: null })
  expect((await call(ADMIN, 'owner', `/sync/member/churches/${churchId}/devices`, 'POST')).status).toBe(403)
  expect((await call(ADMIN, 'owner', '/sync/member/libraries')).status).toBe(403)
  // An admin ticket is no owner's either.
  expect((await call(ADMIN, 'admin', '/sync/owner/churches')).status).toBe(401)

  expect((await body<{ adminPanelUrl: string }>(as(ADMIN, '/sync/member/churches'))).adminPanelUrl).toBe(
    'https://api.test/admin'
  )
  const removed = { ...env, ADMIN_EMAILS: 'someone.else@example.com' } as Bindings
  for (const [path, method] of [
    ['/sync/member/churches', 'GET'],
    [`/sync/member/churches/${churchId}/devices`, 'POST'],
    ['/sync/member/libraries', 'GET'],
  ]) {
    const refused = await call(ADMIN, 'admin', path, method, removed)
    expect(`${path} ${refused.status}`).toBe(`${path} 403`)
  }
})

test('an admin’s device lasts 12 hours and only while the account is on the list', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Elsewhere')
  const device = await body<{ token: string; expiresAt: number }>(
    as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')
  )
  const now = Math.floor(Date.now() / 1000)
  expect(device.expiresAt).toBeGreaterThanOrEqual(now + 12 * 3600 - 5)
  expect(device.expiresAt).toBeLessThanOrEqual(now + 12 * 3600)
  const path = (on: Bindings = env) =>
    app.request(
      `https://backend.test/sync/churches/${churchId}/path`,
      { headers: { Authorization: `Bearer ${device.token}` } },
      on
    )
  expect((await path()).status).toBe(200)
  // Off the list: refused at once.
  expect((await path({ ...env, ADMIN_EMAILS: '' } as Bindings)).status).toBe(401)
  // A caller that doesn't check admins refuses their devices.
  await expect(authenticate(store, await readChurch(store, churchId), `Bearer ${device.token}`)).rejects.toThrow()
  // Past its expiry: refused.
  setSystemTime(new Date((device.expiresAt + 1) * 1000))
  try {
    expect((await path()).status).toBe(401)
  } finally {
    setSystemTime()
  }
})

test('the sweep revokes admins’ devices past their expiry or the list, audited', async () => {
  const store = createSyncStore(env)
  const [expiring, delisted, kept] = [await church(store, 'A'), await church(store, 'B'), await church(store, 'C')]
  const open = async (account: Account, churchId: string) =>
    body<{ deviceId: string; expiresAt: number }>(as(account, `/sync/member/churches/${churchId}/devices`, 'POST'))
  const first = await open(ADMIN, expiring)
  const second = await open(ADMIN_BY_SUB, delisted)
  const third = await open(ADMIN, kept)
  const audit = (entry: AuditEntry) => appendAudit(auditBucket(), entry)
  const live = async (churchId: string, deviceId: string) =>
    (await readChurch(store, churchId))?.state.devices.some((d) => d.id === deviceId && d.revokedAt === null)
  const pathBefore = (await readChurch(store, expiring))?.state.pathSecret

  // An hour before the first expires, with the second admin off the list.
  const delistedEnv = { ...env, ADMIN_GOOGLE_SUBS: '' } as Bindings
  expect(await sweepAdminDevices(delistedEnv, store, audit, first.expiresAt - 3600)).toBe(1)
  expect(await live(delisted, second.deviceId)).toBe(false)
  expect(await live(expiring, first.deviceId)).toBe(true)

  // The last one opened: the clock may have reached the next second between them.
  expect(await sweepAdminDevices(env, store, audit, third.expiresAt)).toBe(2)
  expect(await live(expiring, first.deviceId)).toBe(false)
  expect(await live(kept, third.deviceId)).toBe(false)
  // Revoking moved the read path the device knew.
  expect((await readChurch(store, expiring))?.state.pathSecret).not.toBe(pathBefore)
  expect(await sweepAdminDevices(env, store, audit, third.expiresAt)).toBe(0)

  const revocations = (await readAudit(auditBucket(), 20)).filter((e) => e.action === 'revoke_admin_device')
  expect(revocations.map((e) => (e.after as { reason: string }).reason).sort()).toEqual(['expired', 'expired', 'not_admin'])
})

/** A call to a church's /sync route with a device's token. */
const withDevice = (token: string, path: string, method = 'GET', payload?: unknown, on: Bindings = env) =>
  app.request(
    `https://backend.test${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    },
    on
  )

async function adminDevice(store: SyncStore) {
  const churchId = await church(store, 'Elsewhere')
  const device = await body<{ deviceId: string; token: string; expiresAt: number }>(
    as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')
  )
  return { churchId, ...device }
}

test('a device an admin’s device makes is bound to the same admin and expiry, and dies with it', async () => {
  const store = createSyncStore(env)
  const parent = await adminDevice(store)
  const made = await withDevice(parent.token, `/sync/churches/${parent.churchId}/devices`, 'POST', {
    userId: 'Singer',
    name: 'Phone',
  })
  expect(made.status).toBe(201)
  const child = await body<{ deviceId: string; token: string }>(made)
  const record = (await readChurch(store, parent.churchId))?.state.devices.find((d) => d.id === child.deviceId)
  expect(record).toMatchObject({
    name: `Phone (Church Hub admin — ${ADMIN.email})`,
    admin: { googleSub: ADMIN.subject, email: ADMIN.email },
    expiresAt: parent.expiresAt,
  })
  expect(await readAudit(auditBucket(), 10)).toContainEqual(
    expect.objectContaining({
      admin: ADMIN.email,
      action: 'add_device_as_admin',
      target: parent.churchId,
      after: expect.objectContaining({ deviceId: child.deviceId, parentDeviceId: parent.deviceId }),
    })
  )
  // Off the allowlist, or past the parent's expiry: refused.
  const path = (on?: Bindings) => withDevice(child.token, `/sync/churches/${parent.churchId}/path`, 'GET', undefined, on)
  expect((await path()).status).toBe(200)
  expect((await path({ ...env, ADMIN_EMAILS: '' } as Bindings)).status).toBe(401)
  setSystemTime(new Date((parent.expiresAt + 1) * 1000))
  try {
    expect((await path()).status).toBe(401)
  } finally {
    setSystemTime()
  }
  // And the sweep revokes both.
  const audit = (entry: AuditEntry) => appendAudit(auditBucket(), entry)
  expect(await sweepAdminDevices(env, store, audit, parent.expiresAt)).toBe(2)
  const live = (await readChurch(store, parent.churchId))?.state.devices.filter((d) => !d.isServer && d.revokedAt === null)
  expect(live).toEqual([])
})

test('a device an admin’s device makes is refused when it can’t be audited', async () => {
  const store = createSyncStore(env)
  const parent = await adminDevice(store)
  const { BACKUP_SECRET: _, ...noAudit } = env
  const refused = await withDevice(parent.token, `/sync/churches/${parent.churchId}/devices`, 'POST', {
    userId: 'Singer',
    name: 'Phone',
  }, noAudit as Bindings)
  expect(refused.status).toBe(503)
  const devices = (await readChurch(store, parent.churchId))?.state.devices ?? []
  expect(devices.filter((d) => !d.isServer)).toHaveLength(1)
})

test('an admin’s device can’t extend its reach: no path rotation, no new sign-in emails, no owner powers', async () => {
  const store = createSyncStore(env)
  const parent = await adminDevice(store)
  const { churchId, token } = parent

  const rotate = await withDevice(token, `/sync/churches/${churchId}/rotate`, 'POST')
  expect(rotate.status).toBe(403)
  expect((await body<{ code: string }>(rotate)).code).toBe('admin_device')

  const versions = (await readChurch(store, churchId))?.state.versions ?? {}
  const upsert = (uuid: string, data: Record<string, unknown>) => ({
    ...user(uuid, data),
    baseVersion: Math.abs(versions[`user:${uuid}`] ?? 0),
  })
  const commit = (changes: unknown[]) => withDevice(token, `/sync/churches/${churchId}/changes`, 'POST', { changes })
  for (const changes of [
    [upsert('Singer', { email: 'admin.personal@example.com' })],
    [upsert('Newcomer', { email: 'admin.personal@example.com' })],
  ]) {
    const refused = await commit(changes)
    expect(refused.status).toBe(403)
    expect((await body<{ code: string }>(refused)).code).toBe('admin_device')
  }
  // Other user changes, the email kept, still work: full access.
  expect((await commit([upsert('Singer', { email: MEMBER.email, permissions: ['songs.view', 'songs.edit'] })])).status).toBe(200)

  // Claiming the church is the church server's alone.
  const claim = await withDevice(token, `/sync/churches/${churchId}/owner`, 'POST', {
    ownerTicket: (await createTicket('owner', ADMIN, SYNC_SECRET)).ticket,
  })
  expect(claim.status).toBe(403)
  // Owner operations (recover, reset, transfer, accept) take an owner ticket: neither the device nor an admin ticket is one.
  for (const action of ['recover', 'reset', 'transfer', 'accept']) {
    for (const bearer of [token, (await createTicket('admin', ADMIN, SYNC_SECRET)).ticket]) {
      const refused = await app.request(
        `https://backend.test/sync/owner/churches/${churchId}/${action}`,
        { method: 'POST', headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'x@example.com' }) },
        env
      )
      expect(`${action} ${refused.status}`).toBe(`${action} 401`)
    }
  }
})

test('a device says whether an admin opened it, the church sees when each was last seen, and the owner is told apart', async () => {
  const store = createSyncStore(env)
  const churchId = await church(store, 'Details')
  const member = await body<{ token: string }>(as(MEMBER, `/sync/member/churches/${churchId}/devices`, 'POST'))
  const admin = await body<{ token: string; expiresAt: number }>(
    as(ADMIN, `/sync/member/churches/${churchId}/devices`, 'POST')
  )
  const device = (token: string) => body<{ isAdmin: boolean; expiresAt: number | null; isServer: boolean }>(
    withDevice(token, `/sync/churches/${churchId}/device`)
  )
  expect(await device(member.token)).toMatchObject({ isAdmin: false, expiresAt: null, isServer: false })
  expect(await device(admin.token)).toMatchObject({ isAdmin: true, expiresAt: admin.expiresAt, isServer: false })

  // Both just called: the church's list says when, and the admin's expiry.
  const listed = async () =>
    (
      await body<{ devices: { name: string; lastSeenAt: number | null; expiresAt: number | null }[] }>(
        withDevice(admin.token, `/sync/churches/${churchId}/devices`)
      )
    ).devices
  const now = Math.floor(Date.now() / 1000)
  const memberRow = (await listed()).find((d) => d.name.startsWith('Web ('))
  const adminRow = (await listed()).find((d) => d.name.startsWith('Church Hub admin'))
  expect(memberRow?.lastSeenAt).toBeGreaterThanOrEqual(now - 5)
  expect(memberRow?.expiresAt).toBeNull()
  expect(adminRow?.expiresAt).toBe(admin.expiresAt)

  // Seen again within ten minutes: not written again; later, it is.
  const before = (await readChurch(store, churchId))?.etag
  await device(member.token)
  expect((await readChurch(store, churchId))?.etag).toBe(before)
  setSystemTime(new Date((now + 11 * 60) * 1000))
  try {
    await device(member.token)
    const later = (await listed()).find((d) => d.name.startsWith('Web ('))
    expect(later?.lastSeenAt).toBeGreaterThanOrEqual(now + 11 * 60)
  } finally {
    setSystemTime()
  }

  // The owner's list marks the church as theirs; a user's doesn't.
  const owned = await body<Listed & { churches: { isOwner: boolean }[] }>(as(OWNER, '/sync/member/churches'))
  const joined = await body<Listed & { churches: { isOwner: boolean }[] }>(as(MEMBER, '/sync/member/churches'))
  expect(owned.churches.find((c) => c.churchId === churchId)?.isOwner).toBe(true)
  expect(joined.churches.find((c) => c.churchId === churchId)?.isOwner).toBe(false)
})
