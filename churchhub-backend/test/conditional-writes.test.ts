import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createBackupBucket } from '../src/backup/storage/createBackupBucket'
import { createBucket } from '../src/sync/createBucket'
import type { Bindings } from '../src/types'
import { storeSignal } from '../src/utils/storeDeadline'

const ENV = {
  S3_ENDPOINT: 'https://s3.example.com',
  S3_BUCKET: 'sync-bucket',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_PUBLIC_URL: 'https://s3.example.com/sync-bucket',
} as unknown as Bindings

const BACKUP = {
  endpoint: 'https://s3.example.com',
  presignEndpoint: 'https://s3.example.com',
  bucket: 'backup-bucket',
  region: 'auto',
  accessKeyId: 'key',
  secretAccessKey: 'secret',
}

const OPTIONS = { contentType: 'application/json', cacheControl: 'no-store' }
const bytes = (text: string) => new TextEncoder().encode(text)

let realFetch: typeof fetch
beforeEach(() => (realFetch = globalThis.fetch))
afterEach(() => (globalThis.fetch = realFetch))

/**
 * A store honouring If-Match and If-None-Match: *, whose next PUT answers
 * 503 either after applying the write (`applied`: the answer is lost) or
 * without applying it (`refused`). Counts the PUTs it received and applied.
 */
function fakeStore() {
  const objects = new Map<string, { body: string; etag: string }>()
  const store = {
    objects,
    putsReceived: 0,
    writesApplied: 0,
    failNextPut: null as 'applied' | 'refused' | null,
  }
  let version = 0
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const key = new URL(request.url).pathname
    const current = objects.get(key)
    if (request.method === 'GET') {
      return current
        ? new Response(current.body, { status: 200, headers: { ETag: current.etag } })
        : new Response(null, { status: 404 })
    }
    if (request.method === 'HEAD') {
      return current
        ? new Response(null, { status: 200, headers: { ETag: current.etag } })
        : new Response(null, { status: 404 })
    }
    if (request.method !== 'PUT') return new Response(null, { status: 204 })
    store.putsReceived++
    const failure = store.failNextPut
    store.failNextPut = null
    if (failure === 'refused') return new Response(null, { status: 503 })
    const ifNoneMatch = request.headers.get('If-None-Match')
    const ifMatch = request.headers.get('If-Match')
    if ((ifNoneMatch === '*' && current) || (ifMatch && ifMatch !== current?.etag)) {
      return new Response(null, { status: 412 })
    }
    const etag = `"${++version}"`
    objects.set(key, { body: await request.text(), etag })
    store.writesApplied++
    return failure === 'applied'
      ? new Response(null, { status: 503 })
      : new Response(null, { status: 200, headers: { ETag: etag } })
  }) as typeof fetch
  return store
}

describe('a conditional write whose answer is lost', () => {
  test('If-None-Match: the write that landed is success, written once, not a conflict', async () => {
    const store = fakeStore()
    store.failNextPut = 'applied'
    const etag = await createBucket(ENV).put('head.json', bytes('{"seq":1}'), {
      ...OPTIONS,
      ifNoneMatch: '*',
    })
    expect(etag).toBe('"1"')
    expect(store.writesApplied).toBe(1)
    expect(store.putsReceived).toBe(1)
  })

  test('If-Match: the write that landed is success with its new ETag, written once', async () => {
    const store = fakeStore()
    const bucket = createBucket(ENV)
    const first = await bucket.put('state.json', bytes('{"seq":1}'), OPTIONS)
    store.failNextPut = 'applied'
    const etag = await bucket.put('state.json', bytes('{"seq":2}'), {
      ...OPTIONS,
      ifMatch: first as string,
    })
    expect(etag).toBe('"2"')
    expect(store.writesApplied).toBe(2)
  })

  test('a write the store failed without applying is sent again, and lands once', async () => {
    const store = fakeStore()
    store.failNextPut = 'refused'
    const etag = await createBucket(ENV).put('head.json', bytes('{"seq":1}'), {
      ...OPTIONS,
      ifNoneMatch: '*',
    })
    expect(etag).toBe('"1"')
    expect(store.writesApplied).toBe(1)
    expect(store.putsReceived).toBe(2)
  })

  test('another writer winning meanwhile is still a conflict', async () => {
    const store = fakeStore()
    const bucket = createBucket(ENV)
    const first = (await bucket.put('state.json', bytes('{"seq":1}'), OPTIONS)) as string
    store.failNextPut = 'refused'
    // Someone else writes while our failed try is being settled.
    const pending = bucket.put('state.json', bytes('{"seq":2,"by":"us"}'), {
      ...OPTIONS,
      ifMatch: first,
    })
    store.objects.set('/sync-bucket/state.json', { body: '{"seq":2,"by":"them"}', etag: '"9"' })
    expect(await pending).toBeNull()
    expect(store.objects.get('/sync-bucket/state.json')?.body).toBe('{"seq":2,"by":"them"}')
  })

  test('a real refusal is still a refusal, sent once', async () => {
    const store = fakeStore()
    const bucket = createBucket(ENV)
    await bucket.put('head.json', bytes('{"seq":1}'), OPTIONS)
    const refused = await bucket.put('head.json', bytes('{"seq":2}'), {
      ...OPTIONS,
      ifNoneMatch: '*',
    })
    expect(refused).toBeNull()
    expect(store.putsReceived).toBe(2)
  })

  test('the backup bucket: the write that landed is success, written once', async () => {
    const store = fakeStore()
    store.failNextPut = 'applied'
    const etag = await createBackupBucket(BACKUP).put('accounts/a.json', '{"v":1}', {
      ifNoneMatch: '*',
    })
    expect(etag).toBe('"1"')
    expect(store.writesApplied).toBe(1)
    expect(store.putsReceived).toBe(1)
  })
})

describe('store call deadlines', () => {
  test('a call to a store that never answers ends at its deadline', async () => {
    const hanging = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) })
    try {
      const startedAt = Date.now()
      const call = realFetch(`http://localhost:${hanging.port}/bucket/key`, {
        signal: storeSignal(100),
      })
      await expect(call).rejects.toThrow()
      expect(Date.now() - startedAt).toBeLessThan(1_000)
    } finally {
      hanging.stop(true)
    }
  })

  test("the caller's own signal ends a call before its deadline", async () => {
    const caller = new AbortController()
    const signal = storeSignal(60_000, caller.signal)
    expect(signal.aborted).toBe(false)
    caller.abort()
    expect(signal.aborted).toBe(true)
  })

  test('every bucket call carries a deadline', async () => {
    const signals: (AbortSignal | undefined)[] = []
    fakeStore()
    const store = globalThis.fetch
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      signals.push(input instanceof Request ? input.signal : init?.signal ?? undefined)
      return store(input, init)
    }) as typeof fetch
    const bucket = createBucket(ENV)
    await bucket.put('a.json', bytes('{}'), OPTIONS)
    await bucket.get('a.json')
    await bucket.etag('a.json')
    await bucket.delete('a.json')
    expect(signals).toHaveLength(4)
    for (const signal of signals) {
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(signal?.aborted).toBe(false)
    }
  })
})
