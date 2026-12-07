import { describe, expect, test } from 'bun:test'
import { createRedisHub, type RedisHubClient } from '../src/node/createRedisHub'

/**
 * The shared screens' hub across replicas (T-3028), on a stand-in for Redis
 * Pub/Sub and hashes: a snapshot published on one replica reaches the
 * viewers of another, and the PC sees every replica's viewers summed.
 */
function createFakeRedis() {
  const channels = new Map<string, Set<(message: string) => void>>()
  const hashes = new Map<string, Map<string, string>>()
  const client: RedisHubClient = {
    async publish(channel, message) {
      for (const listener of channels.get(channel) ?? []) listener(message)
    },
    async hSet(key, field, value) {
      const hash = hashes.get(key) ?? new Map()
      hash.set(field, value)
      hashes.set(key, hash)
    },
    async hGetAll(key) {
      return Object.fromEntries(hashes.get(key) ?? [])
    },
    async expire() {},
    duplicate() {
      const mine = new Map<string, (message: string) => void>()
      return {
        async connect() {},
        on() {},
        async subscribe(channel, listener) {
          const set = channels.get(channel) ?? new Set()
          set.add(listener)
          channels.set(channel, set)
          mine.set(channel, listener)
        },
        async unsubscribe(channel) {
          const listener = mine.get(channel)
          if (listener) channels.get(channel)?.delete(listener)
          mine.delete(channel)
        },
      }
    },
  }
  return { client, channels }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

describe('redis hub', () => {
  test('a snapshot published on one replica reaches the viewers of another', async () => {
    const redis = createFakeRedis()
    const one = createRedisHub(redis.client, 'one')
    const two = createRedisHub(redis.client, 'two')
    const seen: string[] = []
    const stop = two.subscribe('ch', (message) => seen.push(message))
    two.subscribe('ch', () => {})
    one.subscribe('ch', () => {})
    await settle()
    await one.publish('ch', 'hello')
    expect(seen).toEqual(['hello'])
    expect(await one.viewers('ch')).toBe(3)

    stop()
    await settle()
    expect(await one.viewers('ch')).toBe(2)
  })

  test('a replica with no viewers left stops listening', async () => {
    const redis = createFakeRedis()
    const hub = createRedisHub(redis.client, 'one')
    const stop = hub.subscribe('ch', () => {})
    await settle()
    expect(redis.channels.get('shared-screen:ch')?.size).toBe(1)
    stop()
    await settle()
    expect(redis.channels.get('shared-screen:ch')?.size).toBe(0)
  })

  test('a replica that stopped reporting no longer counts', async () => {
    const redis = createFakeRedis()
    let time = 0
    const gone = createRedisHub(redis.client, 'gone', () => time)
    gone.subscribe('ch', () => {})
    await settle()
    time = 10 * 60_000
    const live = createRedisHub(redis.client, 'live', () => time)
    expect(await live.viewers('ch')).toBe(0)
  })
})
