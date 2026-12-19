import { afterEach, beforeEach, expect } from 'bun:test'
import app from '../../src/index'
import { createLiveRegistry } from '../../src/live/createLiveRegistry'
import { createMemoryHub } from '../../src/sharedScreens/createMemoryHub'
import { addDevice } from '../../src/sync/addDevice'
import { authenticate } from '../../src/sync/authenticate'
import { commitChanges } from '../../src/sync/commitChanges'
import { registerChurch } from '../../src/sync/registerChurch'
import { createSyncStore } from '../../src/sync/state/createSyncStore'
import { readChurch } from '../../src/sync/state/readChurch'
import type { Bindings } from '../../src/types'
import { MemoryS3 } from './memoryS3'
import { memoryKv } from './memoryKv'

/**
 * The /live tests' setting: an in-memory S3 behind `fetch`, the bindings
 * (a fresh live registry per test), a church with devices of each kind,
 * and the calls and streams they make. `live.env` may be replaced in a test.
 */
export const STATE_BUCKET = 'sync-states'

export const live = { s3: new MemoryS3(), env: liveEnv() }

export function liveEnv(registry = createLiveRegistry(createMemoryHub())): Bindings {
  return {
    SYNC_SECRET: 'test-sync-secret',
    SIGNALING_KV: memoryKv() as unknown as KVNamespace,
    S3_ENDPOINT: 'https://s3.test',
    S3_BUCKET: 'sync',
    S3_STATE_BUCKET: STATE_BUCKET,
    S3_ACCESS_KEY_ID: 'test-access-key',
    S3_SECRET_ACCESS_KEY: 'test-secret-key',
    S3_PUBLIC_URL: 'https://bucket.test/sync',
    LIVE_REGISTRY: registry,
  } as unknown as Bindings
}

/** Installs the setting around each test of the calling file. */
export function useLiveHarness(): void {
  const realFetch = globalThis.fetch
  beforeEach(() => {
    live.s3 = new MemoryS3()
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
      live.s3.handle(new Request(input, init))) as typeof fetch
    live.env = liveEnv()
  })
  afterEach(async () => {
    await live.env.LIVE_REGISTRY?.flush()
    globalThis.fetch = realFetch
  })
}

export const user = (uuid: string, permissions: string[]) => ({
  type: 'user' as const,
  uuid,
  op: 'upsert' as const,
  baseVersion: 0,
  author: null,
  data: { uuid, name: uuid, roleUuid: null, isSuperAdmin: 0, isActive: 1, permissions },
})

/** A church with its PC, an operator's, a viewer's and a stranger's devices. */
export async function church() {
  const store = createSyncStore(live.env)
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

export const call = (path: string, init: RequestInit = {}, token?: string) =>
  app.request(
    `https://backend.test${path}`,
    {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    },
    live.env
  )

/** A JSON body sent with the device's token. */
export const send = (path: string, method: string, token: string, body?: unknown) =>
  call(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) }, token)

/** A live state with nothing on the screens: the fields every state has. */
export const BLANK_STATE = {
  v: 1,
  isPresenting: false,
  isHidden: false,
  temporaryContent: null,
  slideHighlights: [],
  currentSongSlide: null,
  lastSongSlide: null,
  refs: {},
}

let nonce = 0
/** PUTs a live state: `state`'s fields over a blank one. */
export const put = (churchId: string, token: string, state: object, extra: object = {}) =>
  send(`/live/churches/${churchId}`, 'PUT', token, {
    id: `state-${++nonce}-x`,
    state: { ...BLANK_STATE, ...state },
    ...extra,
  })

export const lease = (churchId: string, token: string, method: 'POST' | 'DELETE' = 'POST') =>
  call(`/live/churches/${churchId}/lease`, { method }, token)

export type LiveEvent = { event: string; data: Record<string, unknown> }

/** A follower's stream (`query`: e.g. `?mesh=1`): each event as it comes, in order. */
export async function follow(churchId: string, token: string, query = '') {
  const response = await call(`/live/churches/${churchId}/stream${query}`, {}, token)
  expect(response.status).toBe(200)
  expect(response.headers.get('X-Accel-Buffering')).toBe('no')
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  return {
    async next(): Promise<LiveEvent> {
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
