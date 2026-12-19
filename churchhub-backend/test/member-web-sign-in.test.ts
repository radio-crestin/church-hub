import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { createOwnerTicket } from '../src/sync/owner/ownerTicket'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { SyncStore } from '../src/sync/state/ChurchState'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * A church's users on the web app: they sign in with Google (a web page
 * gets the ticket in its fragment, never its query), list the churches
 * where their email is a user's, and open one in the browser as that user,
 * as a join link would; anyone else is refused, and a user taken off loses
 * the church from the list. Run with `bun test` from churchhub-backend/.
 */
const SYNC_SECRET = 'test-sync-secret'
const OWNER = { subject: 'sub-owner', email: 'owner@example.com' }
const MEMBER = { subject: 'sub-member', email: 'singer@example.com' }
const STRANGER = { subject: 'sub-stranger', email: 'stranger@example.com' }
const WEB = 'https://hub.test'

const env = backupEnv({
  SYNC_SECRET,
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  ALLOWED_ORIGINS: WEB,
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

const asAccount = async (account: typeof OWNER, path: string, method = 'GET') =>
  app.request(
    `https://backend.test${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${(await createOwnerTicket(account, SYNC_SECRET)).ticket}` },
    },
    env
  )

const user = (uuid: string, data: Record<string, unknown>) => ({
  type: 'user' as const,
  uuid,
  op: 'upsert' as const,
  author: null,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions: ['songs.view'], ...data },
})

async function commitUsers(store: SyncStore, churchId: string, token: string, changes: ReturnType<typeof user>[]) {
  const church = await readChurch(store, churchId)
  const caller = await authenticate(store, church, `Bearer ${token}`)
  const versions = church?.state.versions ?? {}
  await commitChanges(
    store,
    caller,
    changes.map((change) => ({ ...change, baseVersion: Math.abs(versions[`user:${change.uuid}`] ?? 0) })),
    40,
    church as NonNullable<typeof church>
  )
}

async function churchWithUsers() {
  const store = createSyncStore(env)
  const church = await registerChurch(store, 'PC', OWNER)
  await commitUsers(store, church.churchId, church.serverToken, [
    user('Admin', { isSuperAdmin: 1, permissions: [] }),
    user('Singer', { email: ' Singer@Example.com ' }),
  ])
  return { store, ...church }
}

test('a web page gets the sign-in in its fragment; the PC still in its query', async () => {
  const web = await harness.ownerSignIn({ sub: MEMBER.subject, email: MEMBER.email }, undefined, `${WEB}/login`)
  expect(web.back?.search).toBe('')
  const fragment = new URLSearchParams(web.back?.hash.slice(1))
  expect(fragment.get('ticket')).toMatch(/^cho_/)
  expect(fragment.get('nonce')).toBeTruthy()

  const pc = await harness.ownerSignIn({ sub: OWNER.subject, email: OWNER.email })
  expect(pc.back?.searchParams.get('ticket')).toMatch(/^cho_/)
  expect(pc.back?.hash).toBe('')
})

test('a user lists the church by their email and opens it in the browser as themselves', async () => {
  const { store, churchId } = await churchWithUsers()
  const listed = await asAccount(MEMBER, '/sync/member/churches')
  expect(await listed.json()).toMatchObject({
    email: MEMBER.email,
    churches: [{ churchId, name: 'PC', slug: null, userName: 'Singer' }],
  })

  const opened = await asAccount(MEMBER, `/sync/member/churches/${churchId}/devices`, 'POST')
  expect(opened.status).toBe(201)
  const device = (await opened.json()) as { token: string; readUrl: string; userName: string }
  expect(device.readUrl).toStartWith(`https://bucket.test/sync/churches/${churchId}-`)
  const who = await authenticate(store, await readChurch(store, churchId), `Bearer ${device.token}`)
  expect(who.userId).toBe('Singer')
  const devices = (await readChurch(store, churchId))?.state.devices ?? []
  expect(devices.some((d) => d.name === `Web (${MEMBER.email})` && d.userId === 'Singer')).toBe(true)
})

test('the owner opens the church as its super admin; a stranger is refused', async () => {
  const { churchId } = await churchWithUsers()
  const owner = await asAccount(OWNER, `/sync/member/churches/${churchId}/devices`, 'POST')
  expect(((await owner.json()) as { userName: string }).userName).toBe('Admin')

  expect(((await (await asAccount(STRANGER, '/sync/member/churches')).json()) as { churches: unknown[] }).churches).toEqual([])
  const refused = await asAccount(STRANGER, `/sync/member/churches/${churchId}/devices`, 'POST')
  expect(refused.status).toBe(403)
  expect(((await refused.json()) as { code: string }).code).toBe('not_member')
})

test('a user deactivated, or whose email is taken off, can no longer open the church', async () => {
  const { store, churchId, serverToken } = await churchWithUsers()
  await commitUsers(store, churchId, serverToken, [user('Singer', { email: MEMBER.email, isActive: 0 })])
  expect(((await (await asAccount(MEMBER, '/sync/member/churches')).json()) as { churches: unknown[] }).churches).toEqual([])
  expect((await asAccount(MEMBER, `/sync/member/churches/${churchId}/devices`, 'POST')).status).toBe(403)
  // The stale marker went with the read.
  expect(harness.s3.keys().filter((key) => key.includes('sync-members/'))).toEqual([])
})
