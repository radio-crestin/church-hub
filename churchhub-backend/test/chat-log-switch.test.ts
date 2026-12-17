import { afterEach, beforeEach, expect, test } from 'bun:test'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * The chat log's per-church switch (CH-245): off by default, turned on
 * and off by a signed-in super admin in the admin panel, audited, and
 * shown in the panel's church list. Run with `bun test` from churchhub-backend/.
 */
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const USER = { sub: 'google-sub-user', email: 'user@example.com' }

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      SYNC_SECRET: 'test-sync-secret',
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

async function signedIn(who = ADMIN) {
  const { cookie } = await harness.adminSignIn(who)
  const session = (await (await harness.adminApi('/session', { cookie })).json()) as { csrfToken?: string }
  return { cookie, csrf: session.csrfToken }
}

const isOn = async (churchId: string) =>
  (await readChurch(createSyncStore(harness.env), churchId))?.state.chatLog === true

test('a super admin turns a church’s chat log on and off; it starts off', async () => {
  const { churchId } = await registerChurch(createSyncStore(harness.env), 'Church PC')
  const admin = await signedIn()
  const listedChat = async () => {
    const { churches } = (await (await harness.adminApi('/directory/churches', admin)).json()) as {
      churches: { churchId: string; chatLog: boolean }[]
    }
    return churches.find((church) => church.churchId === churchId)?.chatLog
  }
  expect(await isOn(churchId)).toBe(false)
  expect(await listedChat()).toBe(false)

  const on = await harness.adminApi(`/churches/${churchId}/chat-log`, { method: 'PUT', body: { enabled: true }, ...admin })
  expect(on.status).toBe(200)
  expect(await on.json()).toEqual({ churchId, chatLog: true })
  expect(await isOn(churchId)).toBe(true)
  expect(await listedChat()).toBe(true)

  await harness.adminApi(`/churches/${churchId}/chat-log`, { method: 'PUT', body: { enabled: false }, ...admin })
  expect(await isOn(churchId)).toBe(false)

  const { entries } = (await (await harness.adminApi('/audit', admin)).json()) as {
    entries: { action: string; target: string | null; before?: unknown; after?: unknown }[]
  }
  const changes = entries.filter((e) => e.action === `PUT /admin/api/churches/${churchId}/chat-log`)
  expect(changes.map(({ target, before, after }) => ({ target, before, after }))).toContainEqual({
    target: churchId,
    before: { chatLog: false },
    after: { chatLog: true },
  })
})

test('anyone else, a bad body or an unknown church is refused', async () => {
  const { churchId } = await registerChurch(createSyncStore(harness.env), 'Church PC')
  const user = await harness.adminSignIn(USER)
  const refused = await harness.adminApi(`/churches/${churchId}/chat-log`, { method: 'PUT', body: { enabled: true }, cookie: user.cookie })
  expect(refused.status).toBe(403)
  const admin = await signedIn()
  const noCsrf = await harness.adminApi(`/churches/${churchId}/chat-log`, { method: 'PUT', body: { enabled: true }, cookie: admin.cookie })
  expect(noCsrf.status).toBe(403)
  const bad = await harness.adminApi(`/churches/${churchId}/chat-log`, { method: 'PUT', body: { enabled: 'yes' }, ...admin })
  expect(bad.status).toBe(400)
  const unknown = await harness.adminApi('/churches/AAAAAAAAAAAAAAAA/chat-log', { method: 'PUT', body: { enabled: true }, ...admin })
  expect(unknown.status).toBe(404)
  expect(await isOn(churchId)).toBe(false)
})
