import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createLiveRegistry } from '../src/live/createLiveRegistry'
import { liveStateKey } from '../src/live/liveStateKey'
import app from '../src/index'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { createMemoryHub } from '../src/sharedScreens/createMemoryHub'
import { addDevice } from '../src/sync/addDevice'
import { commitChanges } from '../src/sync/commitChanges'
import { registerChurch } from '../src/sync/registerChurch'
import { authenticate } from '../src/sync/authenticate'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import type { Bindings } from '../src/types'
import { MemoryS3 } from './support/memoryS3'

/**
 * The live presentation state through the backend (T-3044): device tokens
 * as /sync, a seq per church, the PC's lease, one stream per follower, and
 * the newest state sealed in the states bucket, written at most every
 * 250 ms. Run with `bun test` from churchhub-backend/.
 */
const STATE_BUCKET = 'sync-states'

let s3: MemoryS3
let env: Bindings
const realFetch = globalThis.fetch

function liveEnv(registry = createLiveRegistry(createMemoryHub())): Bindings {
  return {
    SYNC_SECRET: 'test-sync-secret',
    S3_ENDPOINT: 'https://s3.test',
    S3_BUCKET: 'sync',
    S3_STATE_BUCKET: STATE_BUCKET,
    S3_ACCESS_KEY_ID: 'test-access-key',
    S3_SECRET_ACCESS_KEY: 'test-secret-key',
    S3_PUBLIC_URL: 'https://bucket.test/sync',
    LIVE_REGISTRY: registry,
  } as unknown as Bindings
}

beforeEach(() => {
  s3 = new MemoryS3()
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    s3.handle(new Request(input, init))) as typeof fetch
  env = liveEnv()
})
afterEach(async () => {
  await env.LIVE_REGISTRY?.flush()
  globalThis.fetch = realFetch
})

const user = (uuid: string, permissions: string[]) => ({
  type: 'user' as const,
  uuid,
  op: 'upsert' as const,
  baseVersion: 0,
  author: null,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions },
})

/** A church with its PC, an operator's, a viewer's and a stranger's devices. */
async function church() {
  const store = createSyncStore(env)
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  const server = await authenticate(store, await readChurch(store, churchId), `Bearer ${serverToken}`)
  await commitChanges(
    store,
    server,
    [
      user('operator', ['control_room.view', 'control_room.control']),
      user('viewer', ['control_room.view']),
      user('stranger', []),
    ],
    40,
    (await readChurch(store, churchId))!
  )
  const device = async (userId: string) =>
    (await addDevice(store, churchId, { userId, name: userId })).token
  return {
    churchId,
    pc: serverToken,
    operator: await device('operator'),
    viewer: await device('viewer'),
    stranger: await device('stranger'),
  }
}

const call = (path: string, init: RequestInit = {}, token?: string) =>
  app.request(
    `https://backend.test${path}`,
    {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    },
    env
  )

let nonce = 0
const put = (churchId: string, token: string, state: object, extra: object = {}) =>
  call(
    `/live/churches/${churchId}`,
    { method: 'PUT', body: JSON.stringify({ id: `state-${++nonce}-x`, state, ...extra }) },
    token
  )

const lease = (churchId: string, token: string, method: 'POST' | 'DELETE' = 'POST') =>
  call(`/live/churches/${churchId}/lease`, { method }, token)

/** A follower's stream: each event as it comes, in order. */
async function follow(churchId: string, token: string) {
  const response = await call(`/live/churches/${churchId}/stream`, {}, token)
  expect(response.status).toBe(200)
  expect(response.headers.get('X-Accel-Buffering')).toBe('no')
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  return {
    async next(): Promise<{ event: string; data: Record<string, unknown> }> {
      while (true) {
        const end = buffer.indexOf('\n\n')
        if (end >= 0) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (block.startsWith(':')) continue
          const field = (name: string) =>
            block.split('\n').find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? ''
          return { event: field('event'), data: JSON.parse(field('data')) }
        }
        const { value, done } = await reader.read()
        if (done) throw new Error('the stream ended')
        buffer += decoder.decode(value)
      }
    },
    cancel: () => reader.cancel(),
  }
}

const livePuts = () => s3.requests.filter((line) => line.startsWith(`PUT /${STATE_BUCKET}/live/`))

describe('who may', () => {
  test('no token, a bad one or another church’s: 401', async () => {
    const { churchId } = await church()
    const other = await church()
    expect((await call(`/live/churches/${churchId}`)).status).toBe(401)
    expect((await call(`/live/churches/${churchId}`, {}, 'chs_not-a-token')).status).toBe(401)
    expect((await call(`/live/churches/${churchId}`, {}, other.pc)).status).toBe(401)
    expect((await put(churchId, 'chs_not-a-token', { slide: 1 })).status).toBe(401)
  })

  test('a viewer reads and follows but can’t publish', async () => {
    const { churchId, viewer } = await church()
    const response = await put(churchId, viewer, { slide: 1 })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'forbidden', permission: 'control_room.control' })
    expect((await call(`/live/churches/${churchId}`, {}, viewer)).status).toBe(200)
  })

  test('a user without control_room.view gets neither the state nor the stream', async () => {
    const { churchId, stranger } = await church()
    for (const path of ['', '/stream']) {
      const response = await call(`/live/churches/${churchId}${path}`, {}, stranger)
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ code: 'forbidden', permission: 'control_room.view' })
    }
  })

  test('only the church server takes or releases the lease', async () => {
    const { churchId, operator } = await church()
    expect((await lease(churchId, operator)).status).toBe(403)
    expect((await lease(churchId, operator, 'DELETE')).status).toBe(403)
  })

  test('without a registry (the Worker) the routes answer 503 not_available', async () => {
    const { churchId, pc } = await church()
    env = { ...env, LIVE_REGISTRY: undefined }
    const response = await call(`/live/churches/${churchId}`, {}, pc)
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ code: 'not_available' })
  })

  test('answers are never cached', async () => {
    const { churchId, pc } = await church()
    expect((await call(`/live/churches/${churchId}`, {}, pc)).headers.get('Cache-Control')).toBe('no-store')
    expect((await call(`/live/churches/${churchId}`)).headers.get('Cache-Control')).toBe('no-store')
  })
})

describe('publishing', () => {
  test('nothing published yet: seq 0', async () => {
    const { churchId, viewer } = await church()
    expect(await (await call(`/live/churches/${churchId}`, {}, viewer)).json()).toEqual({
      seq: 0,
      id: null,
      state: null,
      writer: null,
      updatedAt: null,
      lease: null,
    })
  })

  test('each change gets the next seq; GET answers the newest with its writer', async () => {
    const { churchId, operator, viewer } = await church()
    const seqs: number[] = []
    for (let slide = 1; slide <= 5; slide++) {
      const response = await put(churchId, operator, { slide }, { peerId: 'peer-of-operator' })
      expect(response.status).toBe(200)
      const body = (await response.json()) as { seq: number; updatedAt: number }
      expect(body.updatedAt).toBeNumber()
      seqs.push(body.seq)
    }
    expect(seqs).toEqual([1, 2, 3, 4, 5])
    const snapshot = await (await call(`/live/churches/${churchId}`, {}, viewer)).json()
    expect(snapshot).toMatchObject({
      seq: 5,
      state: { slide: 5 },
      writer: { isServer: false, peerId: 'peer-of-operator' },
      lease: null,
    })
  })

  test('a bad id or a state that is not an object: 400 invalid_request', async () => {
    const { churchId, operator } = await church()
    const send = (body: unknown) =>
      call(`/live/churches/${churchId}`, { method: 'PUT', body: JSON.stringify(body) }, operator)
    for (const body of [
      { id: 'short', state: {} },
      { id: 'has spaces in it', state: {} },
      { id: 'good-id-123', state: [1, 2] },
      { id: 'good-id-123', state: 'text' },
      { id: 'good-id-123' },
      { id: 'good-id-123', state: {}, peerId: 42 },
    ]) {
      const response = await send(body)
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ code: 'invalid_request' })
    }
  })

  test('a state over 128 KiB: 413 too_large', async () => {
    const { churchId, operator } = await church()
    const response = await put(churchId, operator, { text: 'x'.repeat(130 * 1024) })
    expect(response.status).toBe(413)
    expect(await response.json()).toMatchObject({ code: 'too_large' })
  })

  test('past the limit a device gets 429 rate_limited', async () => {
    const { churchId, operator } = await church()
    env = { ...env, LIVE_RATE_LIMITER: createMemoryRateLimiter({ limit: 3, periodSeconds: 60 }) }
    for (let i = 0; i < 3; i++) expect((await put(churchId, operator, { slide: i })).status).toBe(200)
    const refused = await put(churchId, operator, { slide: 4 })
    expect(refused.status).toBe(429)
    expect(refused.headers.get('Retry-After')).toBe('60')
    expect(await refused.json()).toMatchObject({ code: 'rate_limited' })
  })
})

describe('the stream', () => {
  test('hello first, then every change in order, the writer’s own too', async () => {
    const { churchId, operator, viewer } = await church()
    await put(churchId, operator, { slide: 0 })
    const follower = await follow(churchId, viewer)
    const own = await follow(churchId, operator)
    const hello = await follower.next()
    expect(hello.event).toBe('hello')
    expect(hello.data).toMatchObject({ seq: 1, state: { slide: 0 }, lease: null })
    expect(hello.data.peerId).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect((await own.next()).event).toBe('hello')

    for (let slide = 1; slide <= 4; slide++) await put(churchId, operator, { slide })
    for (const stream of [follower, own]) {
      for (let seq = 2; seq <= 5; seq++) {
        const { event, data } = await stream.next()
        expect(event).toBe('state')
        expect(data).toMatchObject({ seq, state: { slide: seq - 1 }, writer: { isServer: false } })
      }
    }
    await follower.cancel()
    await own.cancel()
  })
})

describe('the PC’s lease', () => {
  test('while the PC holds it, other devices get 409 pc_live and the PC still publishes', async () => {
    const { churchId, pc, operator, viewer } = await church()
    const follower = await follow(churchId, viewer)
    await follower.next()

    const taken = await lease(churchId, pc)
    expect(taken.status).toBe(200)
    const snapshot = (await taken.json()) as { lease: { deviceId: string; expiresAt: number } }
    expect(snapshot.lease.expiresAt).toBeGreaterThan(Date.now())
    expect(await follower.next()).toEqual({ event: 'lease', data: { lease: snapshot.lease } })

    const refused = await put(churchId, operator, { slide: 1 })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toMatchObject({ code: 'pc_live', lease: { deviceId: snapshot.lease.deviceId } })
    expect((await put(churchId, pc, { slide: 2 })).status).toBe(200)
    expect((await follower.next()).data).toMatchObject({ seq: 1, writer: { isServer: true } })

    // A renewal is not announced: the next event is the release.
    expect((await lease(churchId, pc)).status).toBe(200)
    expect((await lease(churchId, pc, 'DELETE')).status).toBe(204)
    expect(await follower.next()).toEqual({ event: 'lease', data: { lease: null } })
    expect((await put(churchId, operator, { slide: 3 })).status).toBe(200)
    await follower.cancel()
  })

  test('a lease not renewed lapses, announced, and the browser publishes again', async () => {
    env = liveEnv(createLiveRegistry(createMemoryHub(), { leaseTtlMs: 80 }))
    const { churchId, pc, operator, viewer } = await church()
    const follower = await follow(churchId, viewer)
    await follower.next()
    await lease(churchId, pc)
    expect((await follower.next()).data.lease).not.toBeNull()
    expect((await put(churchId, operator, { slide: 1 })).status).toBe(409)

    expect(await follower.next()).toEqual({ event: 'lease', data: { lease: null } })
    expect((await put(churchId, operator, { slide: 1 })).status).toBe(200)
    await follower.cancel()
  })
})

describe('persistence', () => {
  test('the newest state is sealed in the states bucket, and a new process reads it back', async () => {
    const { churchId, operator, viewer } = await church()
    await put(churchId, operator, { song: 'Amazing grace', slide: 1 })
    await put(churchId, operator, { song: 'Amazing grace', slide: 2 })
    await env.LIVE_REGISTRY!.flush()

    const sealed = s3.objects.get(`${STATE_BUCKET}/${liveStateKey(churchId)}`)
    expect(sealed).toBeDefined()
    expect(new TextDecoder('latin1').decode(sealed)).not.toContain('Amazing')

    env = { ...env, LIVE_REGISTRY: createLiveRegistry(createMemoryHub()) }
    const snapshot = await (await call(`/live/churches/${churchId}`, {}, viewer)).json()
    expect(snapshot).toMatchObject({ seq: 2, state: { song: 'Amazing grace', slide: 2 } })
    expect((await (await put(churchId, operator, { slide: 3 })).json()) as object).toMatchObject({ seq: 3 })
  })

  test('a burst of changes is merged into a few writes that end on the last one', async () => {
    const { churchId, operator, viewer } = await church()
    for (let slide = 1; slide <= 30; slide++) {
      expect((await put(churchId, operator, { slide })).status).toBe(200)
    }
    await env.LIVE_REGISTRY!.flush()
    expect(livePuts().length).toBeLessThan(10)

    env = { ...env, LIVE_REGISTRY: createLiveRegistry(createMemoryHub()) }
    const snapshot = await (await call(`/live/churches/${churchId}`, {}, viewer)).json()
    expect(snapshot).toMatchObject({ seq: 30, state: { slide: 30 } })
  })

  test('a newer seq another process saved is adopted, not overwritten', async () => {
    const { churchId, operator, viewer } = await church()
    await put(churchId, operator, { slide: 1 })
    await env.LIVE_REGISTRY!.flush()
    const here = env.LIVE_REGISTRY!

    // Another replica, starting from the bucket, publishes further.
    env = { ...env, LIVE_REGISTRY: createLiveRegistry(createMemoryHub()) }
    for (let slide = 2; slide <= 4; slide++) await put(churchId, operator, { slide })
    await env.LIVE_REGISTRY!.flush()

    // This one saves an older change: its write loses, and it takes seq 4.
    env = { ...env, LIVE_REGISTRY: here }
    const response = await put(churchId, operator, { slide: 'stale' })
    expect(((await response.json()) as { seq: number }).seq).toBe(2)
    await here.flush()
    const snapshot = await (await call(`/live/churches/${churchId}`, {}, viewer)).json()
    expect(snapshot).toMatchObject({ seq: 4, state: { slide: 4 } })
  })

  test('the routes don’t read the church state from the bucket on each call', async () => {
    const { churchId, operator } = await church()
    await put(churchId, operator, { slide: 0 })
    const reads = () => s3.requests.filter((line) => line.startsWith(`GET /${STATE_BUCKET}/sync-state/`)).length
    const before = reads()
    for (let slide = 1; slide <= 5; slide++) await put(churchId, operator, { slide })
    expect(reads()).toBe(before)
  })
})

test('the sync document lists the live routes', async () => {
  const doc = (await (await app.request('https://backend.test/sync/openapi.json', {}, {})).json()) as {
    paths: Record<string, unknown>
  }
  for (const path of [
    '/live/churches/{churchId}',
    '/live/churches/{churchId}/lease',
    '/live/churches/{churchId}/stream',
  ]) {
    expect(doc.paths[path]).toBeDefined()
  }
})
