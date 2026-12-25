import { accountsFor } from '../accounts/accountsFor'
import { createLiveRegistry } from '../live/createLiveRegistry'
import { createMemoryHub } from '../sharedScreens/createMemoryHub'
import type { SharedScreenHub } from '../sharedScreens/types'
import { createMemoryOfferBell, type OfferBell } from '../signal/offerBell'
import type { Bindings } from '../types'
import { createMemoryKv } from './createMemoryKv'
import { createMemoryRateLimiter } from './createMemoryRateLimiter'
import { createRedisKv } from './createRedisKv'
import { createRedisRateLimiter } from './createRedisRateLimiter'
import { type RateLimiterName, readRateLimitRule } from './readRateLimitRule'
import type { NodeSettings, RedisCommands } from './types'
import { WORKER_VAR_DEFAULTS } from './workerVarDefaults'

/**
 * The Worker's bindings for the same app on Node: settings from the
 * environment, and in place of Cloudflare's KV and rate limiters either Redis
 * (shared by every replica) or this process's memory (one replica only),
 * the shared screens' hub and the signaling relay's offer bell (Redis
 * Pub/Sub, or memory), the live state's
 * registry on that hub (this process's memory: one replica only), and
 * better-auth for signing in (Accounts, which the Worker never has).
 */
export function buildNodeBindings(
  settings: NodeSettings,
  redis: RedisCommands | null,
  hub: SharedScreenHub = createMemoryHub(),
  offerBell: OfferBell = createMemoryOfferBell()
): Bindings {
  const withDefaults = { ...WORKER_VAR_DEFAULTS, ...dropEmpty(settings) }
  const limiter = (name: RateLimiterName) => {
    const rule = readRateLimitRule(settings, name)
    return redis
      ? createRedisRateLimiter(redis, name, rule)
      : createMemoryRateLimiter(rule)
  }
  return {
    ...(withDefaults as unknown as Bindings),
    COOKIE_MAX_AGE: Number(withDefaults.COOKIE_MAX_AGE),
    SIGNALING_KV: redis ? createRedisKv(redis) : createMemoryKv(),
    SYNC_RATE_LIMITER: limiter('SYNC_RATE_LIMITER'),
    PUBLIC_RATE_LIMITER: limiter('PUBLIC_RATE_LIMITER'),
    LIBRARY_RATE_LIMITER: limiter('LIBRARY_RATE_LIMITER'),
    BACKUP_RATE_LIMITER: limiter('BACKUP_RATE_LIMITER'),
    BACKUP_ACCOUNT_RATE_LIMITER: limiter('BACKUP_ACCOUNT_RATE_LIMITER'),
    FEEDBACK_RATE_LIMITER: limiter('FEEDBACK_RATE_LIMITER'),
    FEEDBACK_DAILY_RATE_LIMITER: limiter('FEEDBACK_DAILY_RATE_LIMITER'),
    SHARED_SCREENS_RATE_LIMITER: limiter('SHARED_SCREENS_RATE_LIMITER'),
    VIDEO_LISTS_RATE_LIMITER: limiter('VIDEO_LISTS_RATE_LIMITER'),
    SHARED_SCREENS_HUB: hub,
    LIVE_RATE_LIMITER: limiter('LIVE_RATE_LIMITER'),
    LIVE_REGISTRY: createLiveRegistry(hub),
    CHAT_RATE_LIMITER: limiter('CHAT_RATE_LIMITER'),
    CHAT_CHURCH_RATE_LIMITER: limiter('CHAT_CHURCH_RATE_LIMITER'),
    CHAT_USER_RATE_LIMITER: limiter('CHAT_USER_RATE_LIMITER'),
    CHAT_USER_DAILY_RATE_LIMITER: limiter('CHAT_USER_DAILY_RATE_LIMITER'),
    SIGNAL_RATE_LIMITER: limiter('SIGNAL_RATE_LIMITER'),
    SIGNAL_OFFER_BELL: offerBell,
    ACCOUNTS: accountsFor,
  }
}

/** An empty variable counts as unset, as a missing Worker binding would. */
function dropEmpty(settings: NodeSettings): Record<string, string> {
  return Object.fromEntries(
    Object.entries(settings).filter(
      (entry): entry is [string, string] => !!entry[1]
    )
  )
}
