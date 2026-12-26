import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { isPublicKey } from '../src/cdn/isPublicKey'
import app from '../src/index'
import { addDevice } from '../src/sync/addDevice'
import { authenticate } from '../src/sync/authenticate'
import { churchPrefix } from '../src/sync/churchPrefix'
import { commitChanges } from '../src/sync/commitChanges'
import { MAX_PENDING_UPLOADS } from '../src/sync/media/putMediaItem'
import { stagedMediaKey } from '../src/sync/media/stagedMediaKey'
import {
  FORGET_DELETED_AFTER_SECONDS,
  PURGE_AFTER_SECONDS,
  PURGE_UNLISTED_AFTER_SECONDS,
} from '../src/sync/media/updateMediaIndex'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { backupEnv, BackupHarness } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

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
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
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

test('an upload tells its sender nothing of the church’s secret path, and no reader finds it before it is checked', async () => {
  const { store, churchId, editor } = await church()
  const secret = (await readChurch(store, churchId))?.state.pathSecret ?? ''
  const bytes = jpeg(400, 30)
  const asked = await (await put(churchId, editor, describeFile(bytes))).text()
  expect(secret).not.toBe('')
  expect(asked).not.toContain(secret)

  const { upload: signed } = JSON.parse(asked) as Answer
  await fetch(signed?.url ?? '', { method: 'PUT', headers: signed?.headers, body: bytes })
  const waiting = stagedMediaKey(churchId, sha256(bytes))
  expect(harness.s3.keys()).toContain(waiting)
  expect(isPublicKey(waiting)).toBe(false)

  // Checked: moved into the church's media, whole and with its headers.
  const listed = await (await put(churchId, editor, describeFile(bytes))).text()
  expect(listed).not.toContain(secret)
  const key = `sync/${churchPrefix(churchId, secret)}/media/${sha256(bytes)}`
  expect(harness.s3.objects.get(key)).toEqual(bytes)
  expect(harness.s3.headers.get(key)).toMatchObject({ type: 'image/jpeg', disposition: 'attachment' })
  expect(harness.s3.keys()).not.toContain(waiting)
})

test('a listed file uploaded again before its URL expires leaves nothing behind', async () => {
  const { churchId, editor } = await church()
  const bytes = jpeg(400, 31)
  const { upload: signed } = (await (await put(churchId, editor, describeFile(bytes))).json()) as Answer
  const send = () =>
    fetch(signed?.url ?? '', { method: 'PUT', headers: signed?.headers, body: bytes })
  await send()
  const { media } = (await (await put(churchId, editor, describeFile(bytes))).json()) as Answer
  await send()
  const waiting = stagedMediaKey(churchId, sha256(bytes))
  expect(harness.s3.keys()).toContain(waiting)

  const realNow = Date.now
  Date.now = () => realNow() + (15 * 60 + PURGE_UNLISTED_AFTER_SECONDS + 60) * 1000
  try {
    await put(churchId, editor, describeFile(jpeg(100, 32)))
  } finally {
    Date.now = realNow
  }
  expect(harness.s3.keys()).not.toContain(waiting)
  const index = await mediaIndex(churchId)
  expect(index.media[media?.id ?? '']).toBeDefined()
  expect(harness.s3.keys().some((key) => key.startsWith('churches/') && key.endsWith(sha256(bytes)))).toBe(true)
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
  expect(await mediaIndex(churchId)).toMatchObject({ media: {}, pending: {} })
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

  // A's upload of the same content goes to A's own place only.
  const ofA = (await (await put(a.churchId, a.editor, describeFile(bytes))).json()) as Answer
  expect(new URL(ofA.upload?.url ?? '').pathname).toBe(
    `/sync/${stagedMediaKey(a.churchId, sha256(bytes))}`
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

test('uploads handed out and never listed count against the storage, and stop at a limit', async () => {
  const { churchId, editor } = await church()
  // Signed, uploaded, never listed: still the church's bytes.
  const first = jpeg(3000, 8)
  const { upload: signed } = (await (await put(churchId, editor, describeFile(first))).json()) as Answer
  await fetch(signed?.url ?? '', { method: 'PUT', headers: signed?.headers, body: first })
  const over = await put(churchId, editor, describeFile(jpeg(2000, 9)))
  expect(over.status).toBe(413)
  expect(((await over.json()) as Answer).code).toBe('quota_exceeded')
  // Asking again for the same file is no new charge.
  expect((await put(churchId, editor, describeFile(first))).status).toBe(200)
})

test('at most a set number of uploads may wait to be listed', async () => {
  const roomy = { ...env, SYNC_MEDIA_MAX_BYTES: String(1024 ** 3) } as Bindings
  const store = createSyncStore(roomy)
  const { churchId, serverToken } = await registerChurch(store, 'PC')
  const ask = (seed: number) =>
    app.request(
      `https://backend.test${items(churchId)}`,
      withToken('POST', serverToken, describeFile(jpeg(100, seed))),
      roomy
    )
  for (let seed = 0; seed < MAX_PENDING_UPLOADS; seed++) {
    expect((await ask(seed)).status).toBe(200)
  }
  const refused = await ask(MAX_PENDING_UPLOADS)
  expect(refused.status).toBe(429)
  expect(((await refused.json()) as Answer).code).toBe('too_many_uploads')
})

test('an upload never listed is deleted once its URL expired', async () => {
  const { churchId, editor } = await church()
  const orphan = jpeg(500, 10)
  const { upload: signed } = (await (await put(churchId, editor, describeFile(orphan))).json()) as Answer
  await fetch(signed?.url ?? '', { method: 'PUT', headers: signed?.headers, body: orphan })
  const stored = () => harness.s3.keys().some((key) => key.endsWith(`/media/${sha256(orphan)}`))
  expect(stored()).toBe(true)

  // A later write (another file listed), well after the URL expired.
  const other = jpeg(100, 11)
  const { upload: next } = (await (await put(churchId, editor, describeFile(other))).json()) as Answer
  await fetch(next?.url ?? '', { method: 'PUT', headers: next?.headers, body: other })
  const realNow = Date.now
  Date.now = () => realNow() + (15 * 60 + PURGE_UNLISTED_AFTER_SECONDS + 60) * 1000
  try {
    await put(churchId, editor, describeFile(other))
  } finally {
    Date.now = realNow
  }
  expect(stored()).toBe(false)
  const index = await mediaIndex(churchId)
  expect(index.pending[sha256(orphan)]).toBeUndefined()
  expect(Object.values(index.media).map((m) => (m as { hash: string }).hash)).toEqual([sha256(other)])
})

test('a path move’s cleanup resumes until the old path answers nothing', async () => {
  const { store, churchId, serverToken, editor } = await church()
  const bytes = jpeg(900, 12)
  await upload(churchId, editor, bytes)
  const before = (await readChurch(store, churchId))?.state.pathSecret ?? ''
  const old = `sync/${churchPrefix(churchId, before)}`
  // More objects than one request deletes.
  for (let n = 0; n < 600; n++) harness.s3.objects.set(`${old}/log/${n}-x.json.gz`, new Uint8Array(1))

  const devices = (await (await call(`/sync/churches/${churchId}/devices`, withToken('GET', serverToken))).json()) as {
    devices: { id: string; userId: string | null }[]
  }
  const phone = devices.devices.find((device) => device.userId === 'editor')
  await call(`/sync/churches/${churchId}/devices/${phone?.id}`, withToken('DELETE', serverToken))
  const left = () => [...harness.s3.objects.keys()].filter((key) => key.startsWith(`${old}/`))
  expect(left().length).toBeGreaterThan(0)
  expect((await readChurch(store, churchId))?.state.stalePrefixes).toEqual([churchPrefix(churchId, before)])

  // The church's next request finishes it.
  await call(`/sync/churches/${churchId}/devices`, withToken('GET', serverToken))
  expect(left()).toEqual([])
  expect((await readChurch(store, churchId))?.state.stalePrefixes).toBeUndefined()
  // The revoked device's URL of the file answers nothing.
  expect((await fetch(`https://s3.test/${old}/media/${sha256(bytes)}`)).status).toBe(404)
  const after = (await readChurch(store, churchId))?.state.pathSecret ?? ''
  expect((await fetch(`https://s3.test/sync/${churchPrefix(churchId, after)}/media/${sha256(bytes)}`)).status).toBe(200)
})

test('a hash is one file: another size or type for it is refused, never charged anew', async () => {
  const { churchId, editor } = await church()
  const small = jpeg(100, 13)
  // Signed small, then asked again with the same hash and a larger size.
  expect((await put(churchId, editor, describeFile(small))).status).toBe(200)
  const larger = await put(churchId, editor, { ...describeFile(small), size: 4000 })
  expect(larger.status).toBe(409)
  expect(((await larger.json()) as Answer).code).toBe('media_conflict')
  expect((await put(churchId, editor, { ...describeFile(small), type: 'image/png' })).status).toBe(409)

  // The same for a listed file.
  const listed = jpeg(200, 14)
  await upload(churchId, editor, listed)
  expect((await put(churchId, editor, { ...describeFile(listed), size: 300 })).status).toBe(409)
  const index = await mediaIndex(churchId)
  expect(index.pending[sha256(small)]).toMatchObject({ size: 100, type: 'image/jpeg' })
})

test('bytes that are not the hash they were signed for are deleted and refused', async () => {
  const { churchId, editor } = await church()
  const signedFor = jpeg(500, 15)
  expect((await put(churchId, editor, describeFile(signedFor))).status).toBe(200)
  // A store that ignores the signed checksum took other bytes of that length.
  const key = `sync/${stagedMediaKey(churchId, sha256(signedFor))}`
  harness.s3.objects.set(key, jpeg(500, 16))
  harness.s3.headers.set(key, { type: 'image/jpeg', disposition: 'attachment' })

  const listed = await put(churchId, editor, describeFile(signedFor))
  expect(listed.status).toBe(409)
  expect(((await listed.json()) as Answer).code).toBe('media_conflict')
  expect(harness.s3.objects.has(key)).toBe(false)
  expect((await mediaIndex(churchId)).pending[sha256(signedFor)]).toBeUndefined()
})

test('a built-in file is never uploaded, and its deletion is kept for good', async () => {
  const { churchId, serverToken, editor } = await church()
  const builtIn = 'bea7e008-f3d1-4f28-b428-d8ced373f17a.mp4'
  const refused = await put(churchId, serverToken, { ...describeFile(jpeg(100, 17)), id: builtIn })
  expect(refused.status).toBe(409)
  expect(((await refused.json()) as Answer).code).toBe('built_in_media')

  expect((await call(`${items(churchId)}/${builtIn}`, withToken('DELETE', editor))).status).toBe(200)
  expect((await mediaIndex(churchId)).deleted[builtIn]).toEqual({ deletedAt: expect.any(Number) })
  // Past the memory period, another change still keeps it.
  const other = await upload(churchId, editor, jpeg(100, 18))
  const later = Date.now() + (FORGET_DELETED_AFTER_SECONDS + 60) * 1000
  const realNow = Date.now
  Date.now = () => later
  try {
    expect((await call(`${items(churchId)}/${other.media?.id}`, withToken('DELETE', editor))).status).toBe(200)
  } finally {
    Date.now = realNow
  }
  expect((await mediaIndex(churchId)).media[other.media?.id ?? '']).toBeUndefined()
  expect((await mediaIndex(churchId)).deleted[builtIn]).toBeDefined()
})
