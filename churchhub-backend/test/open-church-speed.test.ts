import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { DIRECTORY_PAGE_SIZE } from '../src/sync/members/listChurchDirectory'
import { createTicket, type TicketKind } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { SyncStore } from '../src/sync/state/ChurchState'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * Opening a church from the web app's sign-in ("Se deschide biserica ta")
 * on a store as slow as production's (Hetzner Object Storage, ~150 ms per
 * object operation): the church list and the device the browser joins with
 * stay within a few round trips, however many churches the service holds.
 * Prints each call's time, S3 requests and steps. Run with `bun test` from
 * churchhub-backend/.
 */
const STORE_LATENCY_MS = 150
/** p95 targets on production storage (T-3042). */
const LIST_BUDGET_MS = 400
const DEVICE_BUDGET_MS = 600

const SYNC_SECRET = 'test-sync-secret'
const ADMIN = { subject: 'sub-admin', email: 'admin@example.com' }
const OWNER = { subject: 'sub-owner', email: 'owner@example.com' }
const MEMBER = { subject: 'sub-member', email: 'singer@example.com' }

const env = backupEnv({
  SYNC_SECRET,
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://bucket.test/sync',
  ADMIN_EMAILS: ADMIN.email,
  // Each call's steps, as debugTimer logs them.
  LOG_LEVEL: 'debug',
} as unknown as Partial<Bindings>)

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(env)
  harness.install()
})
afterEach(() => harness.restore())

const user = (uuid: string, data: Record<string, unknown>) => ({
  type: 'user' as const,
  uuid,
  op: 'upsert' as const,
  author: null,
  baseVersion: 0,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions: ['songs.view'], ...data },
})

async function church(store: SyncStore, name: string) {
  const registered = await registerChurch(store, name, OWNER)
  const current = await readChurch(store, registered.churchId)
  const caller = await authenticate(store, current, `Bearer ${registered.serverToken}`)
  const users = [user('Admin', { isSuperAdmin: 1, permissions: [] }), user('Singer', { email: MEMBER.email })]
  await commitChanges(store, caller, users, 40, current as NonNullable<typeof current>)
  return registered.churchId
}

/** One call on a slow store: its answer, time and S3 requests. */
async function timed(account: typeof ADMIN, kind: TicketKind, path: string, method = 'GET') {
  const authorization = `Bearer ${(await createTicket(kind, account, SYNC_SECRET)).ticket}`
  harness.s3.latencyMs = STORE_LATENCY_MS
  const before = harness.s3.requests.length
  const started = performance.now()
  const response = await app.request(`https://backend.test${path}`, { method, headers: { Authorization: authorization } }, env)
  const ms = Math.round(performance.now() - started)
  harness.s3.latencyMs = 0
  const s3 = harness.s3.requests.length - before
  console.log(`${method} ${path.replace(/[A-Za-z0-9_-]{16,}/g, ':id')} → ${response.status} in ${ms} ms, ${s3} S3 requests`)
  return { response, ms, s3 }
}

type Listed = { churches: { churchId: string; deviceCount: number }[] }

test(
  'a member’s churches and their device each answer within budget',
  async () => {
    const store = createSyncStore(env)
    const ids = [await church(store, 'Bethel'), await church(store, 'Zion')]

    const listed = await timed(MEMBER, 'owner', '/sync/member/churches')
    expect(listed.response.status).toBe(200)
    expect(((await listed.response.json()) as { churches: unknown[] }).churches).toHaveLength(2)
    expect(listed.ms).toBeLessThan(LIST_BUDGET_MS)

    const opened = await timed(MEMBER, 'owner', `/sync/member/churches/${ids[0]}/devices`, 'POST')
    expect(opened.response.status).toBe(201)
    expect(opened.ms).toBeLessThan(DEVICE_BUDGET_MS)
  },
  60_000
)

test(
  'a super admin’s directory and an audited opening each answer within budget',
  async () => {
    const store = createSyncStore(env)
    for (let n = 0; n < DIRECTORY_PAGE_SIZE + 10; n++) await church(store, `PC ${n}`)

    // The first page reads its states at once; the next only lists them.
    const first = await timed(ADMIN, 'admin', '/sync/member/churches')
    expect(first.response.status).toBe(200)
    expect(first.ms).toBeLessThan(LIST_BUDGET_MS)
    const again = await timed(ADMIN, 'admin', '/sync/member/churches')
    const pageOne = ((await again.response.json()) as Listed).churches
    expect(pageOne).toHaveLength(DIRECTORY_PAGE_SIZE)
    expect(again.ms).toBeLessThan(LIST_BUDGET_MS)
    expect(again.s3).toBeLessThanOrEqual(3)
    const search = await timed(ADMIN, 'admin', '/sync/member/churches?query=pc%2042')
    expect(search.ms).toBeLessThan(LIST_BUDGET_MS)

    const churchId = pageOne[3].churchId
    const opened = await timed(ADMIN, 'admin', `/sync/member/churches/${churchId}/devices`, 'POST')
    expect(opened.response.status).toBe(201)
    expect(opened.ms).toBeLessThan(DEVICE_BUDGET_MS)

    // A church that changed since is read again: its new device counts.
    const after = await timed(ADMIN, 'admin', '/sync/member/churches')
    expect(after.s3).toBe(again.s3 + 1)
    const listed = ((await after.response.json()) as Listed).churches
    expect(listed.find((church) => church.churchId === churchId)?.deviceCount).toBe(1)
  },
  120_000
)
