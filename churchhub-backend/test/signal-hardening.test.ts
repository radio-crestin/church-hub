import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import app from '../src/index'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { hostedRoomId } from '../src/signal/hostedRoomId'

/**
 * The relay's guards: unauthenticated writes are limited per address (a
 * hosted room's host only when it opens a new room), and the listener page
 * runs only its own script. Run with `bun test` from churchhub-backend/.
 */
const HOST_KEY = 'host-key-0123456789abcdefghijklmnopqrstuvw'
const LEGACY_ID = 'abcdefghijklmnopqrstuvwxyz012345'
const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n'
const LIMIT = 3

let ROOM: string
let env: Record<string, unknown>

beforeAll(async () => {
  ROOM = await hostedRoomId(HOST_KEY)
})

beforeEach(() => {
  env = {
    SIGNALING_KV: createMemoryKv(),
    SIGNAL_RATE_LIMITER: createMemoryRateLimiter({
      limit: LIMIT,
      periodSeconds: 60,
    }),
  }
})

function post(path: string, body: unknown, from = '203.0.113.7', hostKey?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'CF-Connecting-IP': from,
  }
  if (hostKey) headers.Authorization = `Bearer ${hostKey}`
  return app.request(
    `https://backend.test${path}`,
    { method: 'POST', headers, body: JSON.stringify(body) },
    env
  )
}

describe('the write limit per address', () => {
  test('refuses offers past it with 429 and Retry-After', async () => {
    await post('/signal/register', { secret: ROOM }, '198.51.100.1', HOST_KEY)
    for (let i = 0; i < LIMIT; i++) {
      expect((await post(`/signal/${ROOM}/offer`, { offer: SDP })).status).toBe(200)
    }
    const refused = await post(`/signal/${ROOM}/offer`, { offer: SDP })
    expect(refused.status).toBe(429)
    expect(refused.headers.get('Retry-After')).toBe('60')
  })

  test('counts each address on its own', async () => {
    await post('/signal/register', { secret: ROOM }, '198.51.100.1', HOST_KEY)
    for (let i = 0; i < LIMIT; i++) await post(`/signal/${ROOM}/offer`, { offer: SDP })
    const other = await post(`/signal/${ROOM}/offer`, { offer: SDP }, '203.0.113.8')
    expect(other.status).toBe(200)
  })

  test('never counts a hosted room’s host', async () => {
    for (let i = 0; i < LIMIT * 3; i++) {
      const res = await post('/signal/register', { secret: ROOM }, '203.0.113.7', HOST_KEY)
      expect(res.status).toBe(200)
    }
  })

  test('counts the opening of new hosted rooms, never registering an open one', async () => {
    const keys = Array.from({ length: LIMIT + 1 }, (_, i) => `${HOST_KEY}${i}`)
    const rooms = await Promise.all(keys.map((key) => hostedRoomId(key)))
    for (let i = 0; i < LIMIT; i++) {
      expect((await post('/signal/register', { secret: rooms[i] }, '203.0.113.9', keys[i])).status).toBe(200)
    }
    const refused = await post('/signal/register', { secret: rooms[LIMIT] }, '203.0.113.9', keys[LIMIT])
    expect(refused.status).toBe(429)
    const check = await app.request(`https://backend.test/signal/${rooms[LIMIT]}/check`, {}, env)
    expect((await check.json()).active).toBe(false)
    // The rooms already open keep registering, over the limit too.
    expect((await post('/signal/register', { secret: rooms[0] }, '203.0.113.9', keys[0])).status).toBe(200)
  })

  test('counts a released app’s room, which has no host key', async () => {
    for (let i = 0; i < LIMIT; i++) {
      expect((await post('/signal/register', { secret: LEGACY_ID })).status).toBe(200)
    }
    expect((await post('/signal/register', { secret: LEGACY_ID })).status).toBe(429)
  })
})

describe('the listener page', () => {
  const page = () => app.request(`https://backend.test/listen/${ROOM}`, {}, env)

  test('runs only its own script, by a fresh nonce', async () => {
    const [first, second] = [await page(), await page()]
    const policy = first.headers.get('Content-Security-Policy') ?? ''
    const nonce = policy.match(/script-src 'nonce-([0-9a-f]+)'/)?.[1]
    expect(nonce).toBeDefined()
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("connect-src 'self' https://backend.test")
    expect(await first.text()).toContain(`<script nonce="${nonce}">`)
    expect(second.headers.get('Content-Security-Policy')).not.toBe(policy)
    expect(first.headers.get('Cache-Control')).toBe('no-store')
  })

  test('has a script that parses', async () => {
    const html = await (await page()).text()
    const script = html.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)?.[1]
    expect(script).toBeDefined()
    expect(() => new Function(script as string)).not.toThrow()
  })
})
