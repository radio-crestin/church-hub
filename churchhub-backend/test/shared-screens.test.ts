import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import app from '../src/index'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { createMemoryHub } from '../src/sharedScreens/createMemoryHub'
import { blobHash, sharedScreenChannel } from '../src/sharedScreens/sharedScreenChannel'

/**
 * The shared screens' relay (T-3028): the PC publishes blobs and snapshots
 * with its publish key, viewers holding the channel id stream them, and a
 * revoke or an expiry ends every stream. Run with `bun test`.
 */
const KEY = 'p'.repeat(43)
const OTHER_KEY = 'q'.repeat(43)

let channel: string
let env: Record<string, unknown>

beforeAll(async () => {
  channel = await sharedScreenChannel(KEY, 'v2')
})

beforeEach(() => {
  env = { SIGNALING_KV: createMemoryKv(), SHARED_SCREENS_HUB: createMemoryHub() }
})

const call = (path: string, init: RequestInit = {}, key?: string) =>
  app.request(
    `https://backend.test${path}`,
    {
      ...init,
      headers: {
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    },
    env
  )

const publish = (snapshot: object, key = KEY) =>
  call(`/shared-screens/${channel}/snapshot`, { method: 'PUT', body: JSON.stringify(snapshot) }, key)

/** A viewer's stream: each event as it comes, in order. */
async function watch(id = channel) {
  const response = await call(`/shared-screens/${id}/events`)
  expect(response.status).toBe(200)
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  return {
    async next(): Promise<{ event: string; data: string } | null> {
      while (true) {
        const end = buffer.indexOf('\n\n')
        if (end >= 0) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (block.startsWith(':')) continue
          const field = (name: string) =>
            block.split('\n').find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? ''
          return { event: field('event'), data: field('data') }
        }
        const { value, done } = await reader.read()
        if (done) return null
        buffer += decoder.decode(value)
      }
    },
    cancel: () => reader.cancel(),
  }
}

describe('shared screens relay', () => {
  test('blobs a snapshot carries are kept for viewers who come later', async () => {
    const text = JSON.stringify(['Verse one'])
    const hash = await blobHash(text)
    await publish({ seq: 1, inline: { [hash]: text, ['C'.repeat(32)]: 'forged' } })
    expect(await (await call(`/shared-screens/${channel}/blobs/${hash}`)).text()).toBe(text)
    expect((await call(`/shared-screens/${channel}/blobs/${'C'.repeat(32)}`)).status).toBe(404)
  })

  test('only the publish key writes', async () => {
    expect((await publish({ seq: 1 }, OTHER_KEY)).status).toBe(401)
    expect((await call(`/shared-screens/${channel}/snapshot`, { method: 'PUT', body: '{}' })).status).toBe(401)
    expect((await call(`/shared-screens/${channel}`, { method: 'DELETE' })).status).toBe(401)
    expect((await publish({ seq: 1 })).status).toBe(200)
  })

  test('a blob is kept under the hash of its text, and only that', async () => {
    const text = JSON.stringify({ slides: ['Amazing grace'] })
    const hash = await blobHash(text)
    const put = (h: string) =>
      call(`/shared-screens/${channel}/blobs/${h}`, { method: 'PUT', body: text }, KEY)
    expect((await put('A'.repeat(32))).status).toBe(400)
    expect((await put(hash)).status).toBe(204)
    const got = await call(`/shared-screens/${channel}/blobs/${hash}`)
    expect(got.status).toBe(200)
    expect(got.headers.get('Cache-Control')).toContain('immutable')
    expect(await got.text()).toBe(text)
    expect((await call(`/shared-screens/${channel}/blobs/${'B'.repeat(32)}`)).status).toBe(404)
  })

  test('a viewer gets the newest snapshot at once, then each new one', async () => {
    await publish({ seq: 1, slide: 'first' })
    const viewer = await watch()
    expect(await viewer.next()).toEqual({ event: 'snapshot', data: JSON.stringify({ seq: 1, slide: 'first' }) })
    const answer = await publish({ seq: 2, slide: 'second' })
    expect(await answer.json()).toMatchObject({ viewers: 1, store: expect.any(String) })
    expect((await viewer.next())?.data).toBe(JSON.stringify({ seq: 2, slide: 'second' }))
    const counted = await call(`/shared-screens/${channel}/viewers`, {}, KEY)
    expect(await counted.json()).toEqual({ viewers: 1 })
    await viewer.cancel()
  })

  test('revoking ends every stream, and the link never opens again', async () => {
    await publish({ seq: 1 })
    const viewer = await watch()
    await viewer.next()
    expect((await call(`/shared-screens/${channel}`, { method: 'DELETE' }, KEY)).status).toBe(204)
    expect(await viewer.next()).toEqual({ event: 'end', data: JSON.stringify({ reason: 'revoked' }) })
    expect(await viewer.next()).toBeNull()
    const again = await call(`/shared-screens/${channel}/events`)
    expect(again.status).toBe(410)
    expect((await again.json()).reason).toBe('revoked')
    expect((await publish({ seq: 2 })).status).toBe(410)
  })

  test('a link past its expiry ends its streams and opens no more', async () => {
    const viewerOf = async () => {
      await publish({ seq: 1, expiresAt: Date.now() + 300 })
      return watch()
    }
    const viewer = await viewerOf()
    await viewer.next()
    expect(await viewer.next()).toEqual({ event: 'end', data: JSON.stringify({ reason: 'expired' }) })
    const later = await call(`/shared-screens/${channel}/events`)
    expect(later.status).toBe(410)
    expect((await later.json()).reason).toBe('expired')
  })

  test('viewers are limited per address', async () => {
    env.SHARED_SCREENS_RATE_LIMITER = createMemoryRateLimiter({ limit: 1, periodSeconds: 60 })
    const first = await watch()
    expect((await call(`/shared-screens/${channel}/events`)).status).toBe(429)
    await first.cancel()
  })

  test('without a hub (the Worker) the live routes answer 503', async () => {
    env = { SIGNALING_KV: createMemoryKv() }
    expect((await call(`/shared-screens/${channel}/events`)).status).toBe(503)
    expect((await publish({ seq: 1 })).status).toBe(503)
  })

  test('an id that is no channel is not found', async () => {
    expect((await call('/shared-screens/nope/events')).status).toBe(404)
    // A short (v2) id is 22 characters, a v1 id 43: not the other's length.
    const v1 = await sharedScreenChannel(KEY, 'v1')
    for (const id of [`v2${v1.slice(2)}`, `v1${channel.slice(2)}`, `v3${channel.slice(2)}`]) {
      expect((await call(`/shared-screens/${id}/events`)).status).toBe(404)
    }
  })

  test('a link made before the short ones (a v1 id) still opens, to its key only', async () => {
    const v1 = await sharedScreenChannel(KEY, 'v1')
    expect(v1).toMatch(/^v1[\w-]{43}$/)
    expect(channel).toBe(`v2${v1.slice(2, 24)}`)
    const put = (id: string, key: string) =>
      call(`/shared-screens/${id}/snapshot`, { method: 'PUT', body: JSON.stringify({ seq: 1 }) }, key)
    expect((await put(v1, OTHER_KEY)).status).toBe(401)
    expect((await put(await sharedScreenChannel(OTHER_KEY, 'v2'), KEY)).status).toBe(401)
    expect((await put(v1, KEY)).status).toBe(200)
    const viewer = await watch(v1)
    expect(await viewer.next()).toEqual({ event: 'snapshot', data: JSON.stringify({ seq: 1 }) })
    await viewer.cancel()
  })
})
