import { createMemoryOfferBell, type OfferBell } from '../signal/offerBell'
import type { RedisSubscriber } from './createRedisHub'

/** The commands the bell uses (node-redis' client has them). */
export interface RedisBellClient {
  publish(channel: string, message: string): Promise<unknown>
  duplicate(): RedisSubscriber
}

/** One channel for every room: offers are rare, a replica wakes its own. */
const CHANNEL = 'signal-offers'

/**
 * The offer bell across replicas: an offer left on one replica is announced
 * on a Redis Pub/Sub channel (the room's id), and every replica wakes the
 * requests it holds for that room. A ring lost while Redis reconnects costs
 * that phone one held request's time, never the offer itself.
 */
export function createRedisOfferBell(redis: RedisBellClient): OfferBell {
  const local = createMemoryOfferBell()
  const subscriber = redis.duplicate()
  subscriber.on('error', (error) =>
    console.error('[redis] offer bell subscriber error:', error.message)
  )
  subscriber
    .connect()
    .then(() => subscriber.subscribe(CHANNEL, (secret) => local.wake(secret)))
    .catch((error: Error) =>
      console.error('[redis] offer bell subscription failed:', error.message)
    )
  return {
    wait: local.wait,
    async ring(secret) {
      await redis.publish(CHANNEL, secret)
    },
  }
}
