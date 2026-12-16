import type { RedisHubClient } from '../../src/node/createRedisHub'

/**
 * A stand-in for Redis Pub/Sub and hashes, shared by the hubs made on it.
 * A subscribe takes `subscribeMs` to reach it, as one to Redis takes a
 * round trip: what is published meanwhile is lost, as on Redis.
 */
export function createFakeRedis({ subscribeMs = 0 } = {}) {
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
          if (subscribeMs > 0) await Bun.sleep(subscribeMs)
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
