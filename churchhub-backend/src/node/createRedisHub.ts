import { createMemoryHub } from '../sharedScreens/createMemoryHub'
import type { SharedScreenHub } from '../sharedScreens/types'

/** The commands the hub uses (node-redis' client has them). */
export interface RedisHubClient {
  publish(channel: string, message: string): Promise<unknown>
  hSet(key: string, field: string, value: string): Promise<unknown>
  hGetAll(key: string): Promise<Record<string, string>>
  expire(key: string, seconds: number): Promise<unknown>
  duplicate(): RedisSubscriber
}

/** A connection of its own for Pub/Sub: one that subscribes runs nothing else. */
export interface RedisSubscriber {
  connect(): Promise<unknown>
  on(event: 'error', listener: (error: Error) => void): unknown
  subscribe(channel: string, listener: (message: string) => void): Promise<unknown>
  unsubscribe(channel: string): Promise<unknown>
}

const PUBSUB_PREFIX = 'shared-screen:'
const viewersKey = (channel: string) => `shared-screen-viewers:${channel}`
/** Each replica reports its viewers this often; older reports don't count. */
const REPORT_MS = 30_000
const STALE_MS = 3 * REPORT_MS

/**
 * The hub across replicas: a snapshot published on one goes through Redis
 * Pub/Sub to each replica with viewers of that channel, which hands it to
 * them. Each replica subscribes to a channel only while it has viewers of
 * it, and keeps its count of them in a Redis hash (replica → "count:time"),
 * summed for the PC.
 */
export function createRedisHub(
  redis: RedisHubClient,
  replica: string = crypto.randomUUID(),
  now: () => number = Date.now
): SharedScreenHub {
  const local = createMemoryHub()
  const subscriber = redis.duplicate()
  subscriber.on('error', (error) => console.error('[redis] hub subscriber error:', error.message))
  const ready = subscriber.connect()
  // Subscribes and unsubscribes reach Redis in the order they were made.
  let queue: Promise<unknown> = ready
  const inOrder = (task: () => Promise<unknown>) => {
    queue = queue.then(task).catch((error: Error) =>
      console.error('[redis] hub subscription failed:', error.message)
    )
  }
  const counts = new Map<string, number>()

  const report = async (channel: string) => {
    const key = viewersKey(channel)
    await redis.hSet(key, replica, `${counts.get(channel) ?? 0}:${now()}`)
    await redis.expire(key, (STALE_MS / 1000) * 2)
  }
  const reportAll = () => {
    for (const channel of counts.keys()) void report(channel).catch(() => {})
  }
  setInterval(reportAll, REPORT_MS).unref?.()

  return {
    subscribe(channel, listener) {
      const before = counts.get(channel) ?? 0
      counts.set(channel, before + 1)
      if (before === 0) {
        inOrder(() =>
          subscriber.subscribe(PUBSUB_PREFIX + channel, (message) => {
            void local.publish(channel, message)
          })
        )
      }
      void report(channel).catch(() => {})
      const stop = local.subscribe(channel, listener)
      return () => {
        stop()
        const left = (counts.get(channel) ?? 1) - 1
        if (left > 0) counts.set(channel, left)
        else counts.delete(channel)
        void report(channel).catch(() => {})
        if (left === 0) {
          inOrder(() => subscriber.unsubscribe(PUBSUB_PREFIX + channel))
        }
      }
    },
    // The subscribes made so far have reached Redis (or failed, logged).
    async subscribed() {
      await queue
    },
    async publish(channel, message) {
      await redis.publish(PUBSUB_PREFIX + channel, message)
    },
    async viewers(channel) {
      const reports = await redis.hGetAll(viewersKey(channel))
      let total = 0
      for (const value of Object.values(reports)) {
        const [count, at] = value.split(':').map(Number)
        if (now() - at <= STALE_MS) total += count
      }
      return total
    },
  }
}
