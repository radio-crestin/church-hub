import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import app from '../src/index'
import { createApiApp } from '../src/node/createApiApp'
import {
  API_CACHE_CONTROL,
  PUBLIC_DOCS_CACHE_CONTROL,
} from '../src/node/defaultCacheControl'
import { createMemoryKv } from '../src/node/createMemoryKv'
import type { Bindings } from '../src/types'

/**
 * HTTP caching on the Node runtime's API (createApiApp): every answer names
 * how long it may be kept (the public docs five minutes, everything else
 * never), reads carry an ETag and answer 304 while it matches, and larger
 * answers are gzipped. Run with `bun test` from churchhub-backend/.
 */
const api = createApiApp(app)
const env = { SIGNALING_KV: createMemoryKv() } as unknown as Bindings
const get = (path: string, headers: Record<string, string> = {}) =>
  api.request(`https://backend.test${path}`, { headers }, env)

describe('Cache-Control by route class', () => {
  test('the public docs: five minutes, the same for everyone', async () => {
    for (const path of ['/sync/openapi.json', '/sync/docs']) {
      expect((await get(path)).headers.get('Cache-Control')).toBe(PUBLIC_DOCS_CACHE_CONTROL)
    }
  })

  test('everything else is never stored', async () => {
    const answers = [
      await get(`/signal/${'r'.repeat(24)}/check`),
      await api.request('https://backend.test/sync/churches', { method: 'POST', body: '{' }, env),
      await get('/sync/churches/x/path', { Authorization: 'Bearer chs_x' }),
      await get('/nothing-here'),
    ]
    for (const answer of answers) {
      expect(answer.headers.get('Cache-Control')).toBe(API_CACHE_CONTROL)
    }
  })

  test("a route's own Cache-Control is kept", async () => {
    expect((await get('/health')).headers.get('Cache-Control')).toBe('no-store')
    // /backup answers all say no-store themselves, its spec too.
    expect((await get('/backup/openapi.json')).headers.get('Cache-Control')).toBe('no-store')
  })

  test('an unknown path is the API’s JSON 404', async () => {
    const answer = await get('/nothing-here')
    expect(answer.status).toBe(404)
    expect(await answer.json()).toEqual({ error: 'Not found' })
  })
})

describe('conditional GET', () => {
  test('a read carries an ETag and answers 304 while it matches', async () => {
    const first = await get('/sync/openapi.json')
    const tag = first.headers.get('ETag')
    expect(tag).toBeTruthy()
    const again = await get('/sync/openapi.json', { 'If-None-Match': tag ?? '' })
    expect(again.status).toBe(304)
    expect(await again.text()).toBe('')
    expect(again.headers.get('Cache-Control')).toBe(PUBLIC_DOCS_CACHE_CONTROL)
    expect((await get('/sync/openapi.json', { 'If-None-Match': '"other"' })).status).toBe(200)
  })

  test('a write gets no ETag', async () => {
    const answer = await api.request(
      'https://backend.test/sync/churches',
      { method: 'POST', body: '{' },
      env
    )
    expect(answer.headers.get('ETag')).toBeNull()
  })
})

describe('compression', () => {
  test('gzips a large answer for a client that takes it', async () => {
    const answer = await get('/sync/openapi.json', { 'Accept-Encoding': 'gzip, br' })
    expect(answer.headers.get('Content-Encoding')).toBe('gzip')
    expect(answer.headers.get('Vary')).toContain('Accept-Encoding')
    const plain = await (await get('/sync/openapi.json')).text()
    const unzipped = await new Response(
      answer.body?.pipeThrough(new DecompressionStream('gzip'))
    ).text()
    expect(unzipped).toBe(plain)
  })

  test('leaves a client without gzip alone', async () => {
    expect((await get('/sync/openapi.json')).headers.get('Content-Encoding')).toBeNull()
  })
})

describe('event streams', () => {
  /** A stream that never ends, like a shared screen's live stream. */
  const live = new Hono<{ Bindings: Bindings }>()
  live.get('/live', (c) =>
    streamSSE(c, async (stream) => {
      await stream.writeSSE({ event: 'snapshot', data: '{}' })
      await new Promise(() => {})
    })
  )
  const liveApi = createApiApp(live)

  test('arrive at once: no ETag hashing, no gzip buffering', async () => {
    const answer = await Promise.race([
      liveApi.request('https://backend.test/live', { headers: { 'Accept-Encoding': 'gzip' } }, env),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
    ])
    expect(answer).not.toBeNull()
    expect(answer?.headers.get('ETag')).toBeNull()
    expect(answer?.headers.get('Content-Encoding')).toBeNull()
    const reader = answer?.body?.getReader()
    const first = await reader?.read()
    expect(new TextDecoder().decode(first?.value)).toContain('event: snapshot')
    await reader?.cancel()
  })
})

