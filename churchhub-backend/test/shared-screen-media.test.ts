import { afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { createMemoryHub } from '../src/sharedScreens/createMemoryHub'
import { sharedScreenChannel } from '../src/sharedScreens/sharedScreenChannel'
import { MemoryS3 } from './support/memoryS3'

/**
 * A shared screen's gallery files: its PC names the church's bucket object
 * of each, and viewers holding the channel read it through the relay, so
 * the church's secret path never reaches them. Run with `bun test`.
 */
const KEY = 'p'.repeat(43)
const HASH = 'a'.repeat(64)
const OBJECT = `churches/church1-s3cr3tpath/media/${HASH}`

let channel: string
let env: Record<string, unknown>
/** The memory KV's clock, moved by the tests. */
let now = Date.now()
let s3: MemoryS3
const realFetch = globalThis.fetch

beforeAll(async () => {
  // A short link's channel (v2), as every new share's: each test below runs
  // on it; the last one on a link made before them (v1).
  channel = await sharedScreenChannel(KEY, 'v2')
})

beforeEach(() => {
  s3 = new MemoryS3()
  s3.objects.set(`sync/${OBJECT}`, new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]))
  s3.headers.set(`sync/${OBJECT}`, { type: 'image/jpeg', disposition: 'attachment' })
  now = Date.now()
  env = {
    SIGNALING_KV: createMemoryKv(() => now),
    SHARED_SCREENS_HUB: createMemoryHub(),
    S3_ENDPOINT: 'https://s3.test',
    S3_BUCKET: 'sync',
  }
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    s3.handle(new Request(input, init))) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

const call = (path: string, init: RequestInit = {}, key?: string) =>
  app.request(
    `https://backend.test${path}`,
    {
      ...init,
      headers: {
        ...(init.headers as Record<string, string>),
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    },
    env
  )

const name = (key: string, hash = HASH, publishKey = KEY, expiresAt: number | null = null) =>
  call(
    `/shared-screens/${channel}/media/${hash}`,
    { method: 'PUT', body: JSON.stringify({ key, expiresAt }) },
    publishKey
  )

/** What the screen shows, as its PC sends it: the link stops at `expiresAt`. */
const show = (expiresAt: number | null = null) =>
  call(`/shared-screens/${channel}/snapshot`, { method: 'PUT', body: JSON.stringify({ expiresAt }) }, KEY)

const read = () => call(`/shared-screens/${channel}/media/${HASH}`)

test('a viewer reads a file its PC named, without the church’s path, with ranges', async () => {
  expect((await show()).status).toBe(200)
  expect((await read()).status).toBe(404)
  expect((await name(OBJECT)).status).toBe(204)

  const file = await call(`/shared-screens/${channel}/media/${HASH}`)
  expect(file.status).toBe(200)
  expect(file.headers.get('Content-Type')).toBe('image/jpeg')
  expect(file.headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(file.headers.get('Location')).toBeNull()
  // The viewer's alone: no shared cache keeps it past a revoke.
  expect(file.headers.get('Cache-Control')).toBe('private, no-store')
  // Shown in <img> on the web app's origin.
  expect(file.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin')
  expect([...file.headers.values()].join(' ')).not.toContain('s3cr3tpath')
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]))

  const part = await call(`/shared-screens/${channel}/media/${HASH}`, { headers: { Range: 'bytes=0-1' } })
  expect(part.status).toBe(206)
  expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8]))
})

test('only the channel’s PC names files, only gallery files of the hash named', async () => {
  expect((await name(OBJECT, HASH, 'q'.repeat(43))).status).toBe(401)
  expect((await name('churches/church1-s3cr3tpath/head.json')).status).toBe(400)
  expect((await name(OBJECT, 'b'.repeat(64))).status).toBe(400)
  expect((await name(`sync-state/church1.bin`)).status).toBe(400)
})

test('a revoked shared screen serves no file, at once', async () => {
  await show()
  await name(OBJECT)
  const before = await call(`/shared-screens/${channel}/media/${HASH}`)
  expect(before.status).toBe(200)
  expect(before.headers.get('Cache-Control')).toBe('private, no-store')
  expect((await call(`/shared-screens/${channel}`, { method: 'DELETE' }, KEY)).status).toBe(204)
  expect((await call(`/shared-screens/${channel}/media/${HASH}`)).status).toBe(410)
})

test('a file is kept no longer than the link works: once it expired, 410', async () => {
  const expiresAt = Date.now() + 10 * 60_000
  await show(expiresAt)
  // A later expiry than the link's is never taken.
  expect((await name(OBJECT, HASH, KEY, expiresAt + 24 * 3600_000)).status).toBe(204)
  expect((await read()).status).toBe(200)
  now = expiresAt + 1000
  const realNow = Date.now
  Date.now = () => now
  try {
    expect((await read()).status).toBe(410)
    // The PC naming a file of the expired link is refused.
    expect((await name(OBJECT, HASH, KEY, expiresAt)).status).toBe(410)
  } finally {
    Date.now = realNow
  }
})

test('the mapping itself expires with the link, even if the snapshot is kept', async () => {
  const expiresAt = Date.now() + 2 * 60_000
  await name(OBJECT, HASH, KEY, expiresAt)
  // A new snapshot that never expires (the PC prolonged the link) can't bring back a mapping past its own expiry.
  await show()
  now = expiresAt + 1000
  expect((await read()).status).toBe(404)
})

test('with no snapshot of the channel, its files answer 410', async () => {
  expect((await name(OBJECT)).status).toBe(204)
  expect((await read()).status).toBe(410)
  expect((await call(`/shared-screens/${channel}/media/${HASH}`, { method: 'HEAD' })).status).toBe(410)
})

test('a link made before short ones (a v1 channel) reads its files too; each channel only its own', async () => {
  const v1 = await sharedScreenChannel(KEY, 'v1')
  const nameOn = (id: string, publishKey: string) =>
    call(`/shared-screens/${id}/media/${HASH}`, { method: 'PUT', body: JSON.stringify({ key: OBJECT, expiresAt: null }) }, publishKey)
  const shown = await call(`/shared-screens/${v1}/snapshot`, { method: 'PUT', body: JSON.stringify({ expiresAt: null }) }, KEY)
  expect(shown.status).toBe(200)
  expect((await nameOn(v1, 'q'.repeat(43))).status).toBe(401)
  expect((await nameOn(v1, KEY)).status).toBe(204)
  expect((await call(`/shared-screens/${v1}/media/${HASH}`)).status).toBe(200)
  // The same key's short channel holds nothing of it: no snapshot, so 410.
  expect((await read()).status).toBe(410)
})
