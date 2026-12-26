import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createSyncGuard, type SyncGuardTiming } from '../src/node/createSyncGuard'
import type { Bindings, SyncReadiness } from '../src/types'

const ENV = {
  SYNC_SECRET: 'secret',
  S3_ENDPOINT: 'https://s3.example.com',
  S3_BUCKET: 'public-bucket',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_PUBLIC_URL: 'https://s3.example.com/public-bucket',
} as unknown as Bindings

let realFetch: typeof fetch
beforeEach(() => (realFetch = globalThis.fetch))
afterEach(() => (globalThis.fetch = realFetch))

/**
 * A bucket that honours conditions on the quoted ETag (`quoted`, as R2 and
 * S3 do), only on the bare one (`bare`, as Hetzner does), or ignores them.
 */
function fakeBucket(mode: 'quoted' | 'bare' | 'ignores') {
  const objects = new Map<string, string>()
  let version = 0
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const key = new URL(request.url).pathname
    if (request.method === 'DELETE') {
      objects.delete(key)
      return new Response(null, { status: 204 })
    }
    const current = objects.get(key)
    if (request.method === 'HEAD') {
      return current
        ? new Response(null, { status: 200, headers: { ETag: current } })
        : new Response(null, { status: 404 })
    }
    const ifNoneMatch = request.headers.get('If-None-Match')
    const ifMatch = request.headers.get('If-Match')
    const matchable = mode === 'bare' ? current?.replace(/"/g, '') : current
    if (mode !== 'ignores' && ((ifNoneMatch === '*' && current) || (ifMatch && ifMatch !== matchable))) {
      return new Response(null, { status: 412 })
    }
    const etag = `"${++version}"`
    objects.set(key, etag)
    return new Response(null, { status: 200, headers: { ETag: etag } })
  }) as typeof fetch
}

const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for the guard to leave this state: how long a probe takes is the machine's load, not the guard's. */
async function readinessAfter(bindingsFor: () => Bindings, state: SyncReadiness) {
  const deadline = Date.now() + 4_000
  while (bindingsFor().SYNC_READINESS === state && Date.now() < deadline) await settle(5)
  return bindingsFor().SYNC_READINESS
}

/** Fast timings: retried at once, a short deadline, rechecked quickly. */
const timing = (overrides: Partial<SyncGuardTiming> = {}): SyncGuardTiming => ({
  retryDelaysMs: [0, 0],
  attemptTimeoutMs: 200,
  recheckMs: 60_000,
  ...overrides,
})

/** A bucket that answers every PUT 503 without storing it, counting them. */
function failingBucket() {
  const calls = { put: 0 }
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    if (request.method === 'PUT') calls.put++
    const status = { PUT: 503, DELETE: 204 }[request.method] ?? 404
    return new Response(null, { status })
  }) as typeof fetch
  return calls
}

describe('createSyncGuard', () => {
  test('keeps SYNC_SECRET once the bucket honours conditional writes', async () => {
    fakeBucket('quoted')
    const bindingsFor = createSyncGuard(ENV)
    expect(bindingsFor().SYNC_SECRET).toBeUndefined()
    expect(bindingsFor().SYNC_READINESS).toBe('starting')
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('enabled')
    expect(bindingsFor().SYNC_SECRET).toBe('secret')
  })

  test('withholds SYNC_SECRET when the bucket ignores them', async () => {
    fakeBucket('ignores')
    const bindingsFor = createSyncGuard(ENV, timing())
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('disabled')
    expect(bindingsFor().SYNC_SECRET).toBeUndefined()
    expect(bindingsFor().S3_ENDPOINT).toBe('https://s3.example.com')
  })

  test('enables sync on a store that matches If-Match only on the bare ETag', async () => {
    fakeBucket('bare')
    const env = { ...ENV, S3_ENDPOINT: 'https://bare-etag.example.com' } as Bindings
    const bindingsFor = createSyncGuard(env)
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('enabled')
  })

  test('probes again after a failure and enables sync once one passes', async () => {
    fakeBucket('ignores')
    const bindingsFor = createSyncGuard(ENV, timing({ retryDelaysMs: [50] }))
    await settle()
    expect(bindingsFor().SYNC_READINESS).toBe('starting')
    fakeBucket('quoted')
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('enabled')
  })

  test('a bucket that never answers fails each probe at its deadline, then sync is disabled', async () => {
    // A real server that takes every request and never answers it.
    const hanging = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) })
    try {
      const endpoint = `http://localhost:${hanging.port}`
      const env = { ...ENV, S3_ENDPOINT: endpoint, S3_PUBLIC_URL: `${endpoint}/public-bucket` } as Bindings
      const startedAt = Date.now()
      const bindingsFor = createSyncGuard(env, timing({ attemptTimeoutMs: 100 }))
      expect(bindingsFor().SYNC_READINESS).toBe('starting')
      while (bindingsFor().SYNC_READINESS === 'starting' && Date.now() - startedAt < 3_000) {
        await settle()
      }
      expect(bindingsFor().SYNC_READINESS).toBe('disabled')
      expect(bindingsFor().SYNC_SECRET).toBeUndefined()
      // Three probes of 100 ms each, not a fetch's own minutes-long wait.
      expect(Date.now() - startedAt).toBeLessThan(2_000)
    } finally {
      hanging.stop(true)
    }
  })

  test('keeps probing once sync is disabled, and enables it when the bucket recovers', async () => {
    fakeBucket('ignores')
    const bindingsFor = createSyncGuard(ENV, timing({ recheckMs: 50 }))
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('disabled')
    fakeBucket('quoted')
    expect(await readinessAfter(bindingsFor, 'disabled')).toBe('enabled')
    expect(bindingsFor().SYNC_SECRET).toBe('secret')
  })

  test('a store that fails a probe write gets it once: no client retries, no blind resend', async () => {
    const calls = failingBucket()
    const bindingsFor = createSyncGuard(ENV, timing({ retryDelaysMs: [] }))
    expect(await readinessAfter(bindingsFor, 'starting')).toBe('disabled')
    expect(calls.put).toBe(1)
  })

  test('passes the bindings through, marked off, when sync is not configured', () => {
    const env = { ...ENV, S3_ENDPOINT: undefined } as unknown as Bindings
    expect(createSyncGuard(env)()).toEqual({ ...env, SYNC_READINESS: 'off' })
  })
})
