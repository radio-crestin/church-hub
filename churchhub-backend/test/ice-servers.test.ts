import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import app from '../src/index'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { DEFAULT_STUN_URLS } from '../src/signal/iceServers'
import { hostedRoomId } from '../src/signal/hostedRoomId'

/**
 * GET /signal/:secret/ice-servers: public STUN for anyone; credentials for
 * the relay's TURN server (coturn's REST scheme) only to a hosted room's host
 * or a device reaching it while it is open, short-lived and never the
 * secret. Run with `bun test` from churchhub-backend/.
 */
const HOST_KEY = 'host-key-0123456789abcdefghijklmnopqrstuvw'
const LEGACY_ID = 'abcdefghijklmnopqrstuvwxyz012345'
const TURN_SECRET = 'turn-shared-secret-for-tests-only-0123456789'
const TURN_URLS = 'turn:turn.test:3478?transport=udp,turns:turn.test:443?transport=tcp'

let ROOM: string
let env: Record<string, unknown>

beforeAll(async () => {
  ROOM = await hostedRoomId(HOST_KEY)
})

beforeEach(() => {
  env = { SIGNALING_KV: createMemoryKv(), TURN_URLS, TURN_SECRET }
})

interface IceAnswer {
  iceServers: Array<{ urls: string[]; username?: string; credential?: string }>
  ttl: number
}

async function ask(room: string, hostKey?: string) {
  const headers: Record<string, string> = { 'CF-Connecting-IP': '203.0.113.7' }
  if (hostKey) headers.Authorization = `Bearer ${hostKey}`
  return app.request(`https://backend.test/signal/${room}/ice-servers`, { headers }, env)
}

/** Whether `credential` is coturn's REST password for `username`: base64(HMAC-SHA1(TURN_SECRET, username)). */
async function isTurnPassword(username: string, credential: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(TURN_SECRET),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['verify']
  )
  const signature = Uint8Array.from(atob(credential), (c) => c.charCodeAt(0))
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(username))
}

const turnOf = async (res: Response) =>
  ((await res.json()) as IceAnswer).iceServers.find((s) => s.username)

const openRoom = () =>
  app.request(
    'https://backend.test/signal/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HOST_KEY}` },
      body: JSON.stringify({ secret: ROOM }),
    },
    env
  )

describe('STUN', () => {
  test('is the public list for anyone, any room, with no TURN configured', async () => {
    env = { SIGNALING_KV: createMemoryKv() }
    const res = await ask(LEGACY_ID)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({
      iceServers: [{ urls: DEFAULT_STUN_URLS }],
      ttl: 8 * 3600,
    })
  })

  test('is STUN_URLS when set', async () => {
    env.STUN_URLS = 'stun:stun.example.org:3478'
    const { iceServers } = (await (await ask(ROOM)).json()) as IceAnswer
    expect(iceServers[0]).toEqual({ urls: ['stun:stun.example.org:3478'] })
  })
})

describe('TURN credentials', () => {
  test('go to the host, by its key', async () => {
    const turn = await turnOf(await ask(ROOM, HOST_KEY))
    expect(turn?.urls).toEqual([
      'turn:turn.test:3478?transport=udp',
      'turns:turn.test:443?transport=tcp',
    ])
  })

  test('go to a device only while the room is open', async () => {
    expect(await turnOf(await ask(ROOM))).toBeUndefined()
    await openRoom()
    expect(await turnOf(await ask(ROOM))).toBeDefined()
  })

  test('never go to a released app’s room, nor with another key', async () => {
    expect(await turnOf(await ask(LEGACY_ID))).toBeUndefined()
    expect(await turnOf(await ask(ROOM, 'host-key-zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'))).toBeUndefined()
  })

  test('are coturn REST credentials that expire after the TTL', async () => {
    env.TURN_TTL_SECONDS = '3600'
    const before = Math.floor(Date.now() / 1000)
    const res = await ask(ROOM, HOST_KEY)
    const text = await res.clone().text()
    const turn = await turnOf(res)
    const [expiry, id] = (turn?.username ?? '').split(':')
    expect(Number(expiry) - before).toBeGreaterThanOrEqual(3600)
    expect(Number(expiry) - before).toBeLessThanOrEqual(3601)
    expect(id).toMatch(/^[0-9a-f]{8}$/)
    expect(await isTurnPassword(turn?.username ?? '', turn?.credential ?? '')).toBe(true)
    expect(JSON.parse(text).ttl).toBe(3600)
    expect(text).not.toContain(TURN_SECRET)
  })

  test('are new for each call', async () => {
    const first = await turnOf(await ask(ROOM, HOST_KEY))
    const second = await turnOf(await ask(ROOM, HOST_KEY))
    expect(first?.username).not.toBe(second?.username)
  })
})

test('is limited per address', async () => {
  env.SIGNAL_RATE_LIMITER = createMemoryRateLimiter({ limit: 2, periodSeconds: 60 })
  expect((await ask(ROOM)).status).toBe(200)
  expect((await ask(ROOM)).status).toBe(200)
  expect((await ask(ROOM)).status).toBe(429)
})
