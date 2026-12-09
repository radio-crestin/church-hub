import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { churchPrefix } from '../src/sync/churchPrefix'
import { commitChanges } from '../src/sync/commitChanges'
import { PURGE_AFTER_SECONDS } from '../src/sync/media/updateMediaIndex'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'

/**
 * A church's uploaded media in its bucket: a device allowed to edit the
 * gallery gets a presigned upload of exactly its file, which is listed
 * once stored and checked; nothing reaches another church's prefix; files
 * that are too large, of another type or over the church's storage are
 * refused with a clear code; a deleted file goes after its grace period.
 * Run with `bun test` from churchhub-backend/.
 */
const env = backupEnv({
  SYNC_SECRET: 'test-sync-secret',
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_STATE_BUCKET: 'sync-states',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://s3.test/sync',
  SYNC_MEDIA_MAX_BYTES: '4096',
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

const JPEG_START = [0xff, 0xd8, 0xff, 0xe0]
function jpeg(size: number, seed = 1): Uint8Array {
  const bytes = new Uint8Array(size).fill(seed)
  bytes.set(JPEG_START)
  return bytes
}
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const describeFile = (bytes: Uint8Array, type = 'image/jpeg') => ({
  hash: sha256(bytes),
  size: bytes.length,
  type,
})

const member = (uuid: string, permissions: string[]) => ({
  type: 'user',
  uuid,
  op: 'upsert',
  author: null,
  baseVersion: 0,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions },
})

/** A church with its PC, a member allowed to edit the gallery and one who isn't. */
async function church() {
  const store = createSyncStore(env)
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  const found = await readChurch(store, churchId)
  const server = await authenticate(store, found, `Bearer ${serverToken}`)
  await commitChanges(
    store,
    server,
    [member('editor', ['displays.edit']), member('viewer', ['displays.view'])] as never,
    40,
    found as NonNullable<typeof found>
  )
  const editor = await addDevice(store, churchId, { userId: 'editor', name: 'Phone' })
  const viewer = await addDevice(store, churchId, { userId: 'viewer', name: 'Tablet' })
  return { store, churchId, serverToken, editor: editor.token, viewer: viewer.token }
}

const items = (churchId: string) => `/sync/churches/${churchId}/media/items`

async function put(churchId: string, token: string, body: unknown) {
  return call(items(churchId), withToken('POST', token, body))
}

type Answer = {
  media?: { id: string; hash: string; size: number; type: string }
  upload?: { url: string; headers: Record<string, string> }
  code?: string
  details?: Record<string, number>
}

/** Asks, PUTs to the presigned URL as a browser would, and asks again. */
async function upload(churchId: string, token: string, bytes: Uint8Array, type = 'image/jpeg') {
  const first = (await (await put(churchId, token, describeFile(bytes, type))).json()) as Answer
  if (!first.upload) return first
  const stored = await fetch(first.upload.url, {
    method: 'PUT',
    headers: first.upload.headers,
    body: bytes,
  })
  expect(stored.status).toBe(200)
  return (await (await put(churchId, token, describeFile(bytes, type))).json()) as Answer
}

async function mediaIndex(churchId: string) {
  const store = createSyncStore(env)
  const state = (await readChurch(store, churchId))?.state
  const key = `sync/${churchPrefix(churchId, state?.pathSecret ?? '')}/media/index.json`
  const bytes = harness.s3.objects.get(key)
  return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null
}

test('a member uploads straight to the bucket: listed once checked, each content once', async () => {
  const { churchId, editor } = await church()
  const bytes = jpeg(1000)
  const answer = await upload(churchId, editor, bytes)
  expect(answer.media?.id).toMatch(/^[0-9a-f-]{36}\.jpg$/)
  expect(answer.media?.hash).toBe(sha256(bytes))

  const index = await mediaIndex(churchId)
  expect(index.media[answer.media?.id ?? '']).toMatchObject({ hash: sha256(bytes), size: 1000 })
  const key = [...harness.s3.objects.keys()].find((name) => name.endsWith(`/media/${sha256(bytes)}`))
  expect(harness.s3.headers.get(key ?? '')).toEqual({ type: 'image/jpeg', disposition: 'attachment' })

  // The same file again: the same entry, no upload.
  const again = (await (await put(churchId, editor, describeFile(bytes))).json()) as Answer
  expect(again.media?.id).toBe(answer.media?.id)
})

test('the presigned upload takes only the file it was signed for', async () => {
  const { churchId, editor } = await church()
  const bytes = jpeg(1000)
  const { upload: signed } = (await (await put(churchId, editor, describeFile(bytes))).json()) as Answer
  const send = (body: Uint8Array, headers = signed?.headers ?? {}) =>
    fetch(signed?.url ?? '', { method: 'PUT', headers, body })

  expect((await send(jpeg(1000, 2))).status).toBe(400) // other bytes: the checksum
  expect((await send(jpeg(999))).status).toBe(403) // another length
  expect((await send(bytes, { ...signed?.headers, 'Content-Type': 'text/html' })).status).toBe(403)
  expect(harness.s3.keys().some((key) => key.includes('/media/') && !key.endsWith('index.json'))).toBe(false)
})

test('a file whose bytes are not its type is deleted and refused', async () => {
  const { churchId, editor } = await church()
  const html = new TextEncoder().encode('<html><script>alert(1)</script></html>')
  const answer = await upload(churchId, editor, html)
  expect(answer.code).toBe('unsupported_type')
  expect(harness.s3.keys().some((key) => key.endsWith(sha256(html)))).toBe(false)
  expect(await mediaIndex(churchId)).toBeNull()
})

test('too large, another type or over the church’s storage: refused with a clear code', async () => {
  const { churchId, editor } = await church()
  const svg = await put(churchId, editor, { hash: 'a'.repeat(64), size: 10, type: 'image/svg+xml' })
  expect(svg.status).toBe(415)
  expect(((await svg.json()) as Answer).code).toBe('unsupported_type')

  const huge = await put(churchId, editor, { hash: 'a'.repeat(64), size: 51 * 1024 ** 2, type: 'image/png' })
  expect(huge.status).toBe(413)
  expect(((await huge.json()) as Answer).code).toBe('file_too_large')

  await upload(churchId, editor, jpeg(3000))
  const full = await put(churchId, editor, describeFile(jpeg(2000, 3)))
  expect(full.status).toBe(413)
  expect(await full.json()).toMatchObject({
    code: 'quota_exceeded',
    usedBytes: 3000,
    quotaBytes: 4096,
  })
})

test('only devices allowed to edit the gallery upload or delete; only the PC names files', async () => {
  const { churchId, editor, viewer } = await church()
  const bytes = jpeg(500)
  expect((await put(churchId, viewer, describeFile(bytes))).status).toBe(403)
  const named = await put(churchId, editor, {
    ...describeFile(bytes),
    id: '00000000-0000-4000-8000-000000000000.jpg',
  })
  expect(named.status).toBe(400)
  const { media } = await upload(churchId, editor, bytes)
  const refused = await call(`${items(churchId)}/${media?.id}`, withToken('DELETE', viewer))
  expect(refused.status).toBe(403)
})

test('no device reads or writes another church’s media', async () => {
  const a = await church()
  const b = await church()
  const bytes = jpeg(800)
  // A's tokens on B's routes.
  expect((await put(b.churchId, a.editor, describeFile(bytes))).status).toBe(401)
  expect((await put(b.churchId, a.serverToken, describeFile(bytes))).status).toBe(401)
  const { media } = await upload(b.churchId, b.editor, bytes)
  expect((await call(`${items(b.churchId)}/${media?.id}`, withToken('DELETE', a.editor))).status).toBe(401)
  expect((await mediaIndex(b.churchId)).media[media?.id ?? '']).toBeDefined()

  // A's upload of the same content goes under A's prefix only.
  const ofA = (await (await put(a.churchId, a.editor, describeFile(bytes))).json()) as Answer
  const stateA = (await readChurch(createSyncStore(env), a.churchId))?.state
  expect(new URL(ofA.upload?.url ?? '').pathname).toBe(
    `/sync/${churchPrefix(a.churchId, stateA?.pathSecret ?? '')}/media/${sha256(bytes)}`
  )
  // A hash that is a path is refused.
  expect((await put(a.churchId, a.editor, { hash: '../x', size: 1, type: 'image/jpeg' })).status).toBe(400)
})

test('the church PC lists its files under its own ids, and never one deleted from the gallery', async () => {
  const { churchId, serverToken, editor } = await church()
  const id = '11111111-2222-4333-8444-555555555555.jpg'
  const bytes = jpeg(600)
  const first = (await (await put(churchId, serverToken, { ...describeFile(bytes), id })).json()) as Answer
  await fetch(first.upload?.url ?? '', { method: 'PUT', headers: first.upload?.headers, body: bytes })
  const listed = (await (await put(churchId, serverToken, { ...describeFile(bytes), id })).json()) as Answer
  expect(listed.media?.id).toBe(id)

  expect((await call(`${items(churchId)}/${id}`, withToken('DELETE', editor))).status).toBe(200)
  const index = await mediaIndex(churchId)
  expect(index.media[id]).toBeUndefined()
  expect(index.deleted[id]).toMatchObject({ hash: sha256(bytes) })
  const again = await put(churchId, serverToken, { ...describeFile(bytes), id })
  expect(again.status).toBe(410)
})

test('a deleted file’s object goes after the grace period, unless another id shares it', async () => {
  const { churchId, editor } = await church()
  const kept = jpeg(700, 4)
  const gone = jpeg(700, 5)
  const { media: keptMedia } = await upload(churchId, editor, kept)
  const { media: goneMedia } = await upload(churchId, editor, gone)
  await call(`${items(churchId)}/${goneMedia?.id}`, withToken('DELETE', editor))
  const stored = (hash: string) => harness.s3.keys().some((key) => key.endsWith(`/media/${hash}`))
  expect(stored(sha256(gone))).toBe(true)

  // Any later write ages the deletions: here, listing a third file.
  const third = jpeg(100, 6)
  const { upload: signed } = (await (await put(churchId, editor, describeFile(third))).json()) as Answer
  await fetch(signed?.url ?? '', { method: 'PUT', headers: signed?.headers, body: third })
  const later = Date.now() + (PURGE_AFTER_SECONDS + 60) * 1000
  const realNow = Date.now
  Date.now = () => later
  try {
    await put(churchId, editor, describeFile(third))
  } finally {
    Date.now = realNow
  }
  expect(stored(sha256(gone))).toBe(false)
  expect(stored(sha256(kept))).toBe(true)
  expect((await mediaIndex(churchId)).media[keptMedia?.id ?? '']).toBeDefined()
})

test('revoking a device moves the media to the new path; the old one is cleared', async () => {
  const { store, churchId, serverToken, editor } = await church()
  const bytes = jpeg(900, 7)
  const { media } = await upload(churchId, editor, bytes)
  const before = (await readChurch(store, churchId))?.state.pathSecret ?? ''
  const devices = (await (await call(`/sync/churches/${churchId}/devices`, withToken('GET', serverToken))).json()) as {
    devices: { id: string; userId: string | null }[]
  }
  const phone = devices.devices.find((device) => device.userId === 'editor')
  await call(`/sync/churches/${churchId}/devices/${phone?.id}`, withToken('DELETE', serverToken))

  const after = (await readChurch(store, churchId))?.state.pathSecret ?? ''
  expect(after).not.toBe(before)
  const at = (secret: string) => `sync/${churchPrefix(churchId, secret)}/media/${sha256(bytes)}`
  expect(harness.s3.objects.has(at(after))).toBe(true)
  expect(harness.s3.objects.has(at(before))).toBe(false)
  expect((await mediaIndex(churchId)).media[media?.id ?? '']).toBeDefined()
})
