import { CHAT_CHURCH_APPENDS_PER_MINUTE } from '../chat/constants'
import type { NodeSettings, RateLimitRule } from './types'

/** The Worker's rate-limit bindings (wrangler.toml), calls a minute. */
const DEFAULT_PER_MINUTE = {
  SYNC_RATE_LIMITER: 3,
  PUBLIC_RATE_LIMITER: 120,
  LIBRARY_RATE_LIMITER: 5,
  BACKUP_RATE_LIMITER: 60,
  BACKUP_ACCOUNT_RATE_LIMITER: 30,
  // A whole congregation watches from one church Wi-Fi address.
  SHARED_SCREENS_RATE_LIMITER: 1200,
  SIGNAL_RATE_LIMITER: 300,
  // The church PC's live changes and lease renewals, per device; streams per IP.
  LIVE_RATE_LIMITER: 600,
  // A device's chat calls: its messages, list calls and clears.
  CHAT_RATE_LIMITER: 300,
  // A church's chat messages, all its devices together.
  CHAT_CHURCH_RATE_LIMITER: CHAT_CHURCH_APPENDS_PER_MINUTE,
}

export type RateLimiterName = keyof typeof DEFAULT_PER_MINUTE

/**
 * A limiter's rule: `<name minus _RATE_LIMITER>_RATE_LIMIT_PER_MINUTE` from
 * the environment (e.g. SYNC_RATE_LIMIT_PER_MINUTE), else the Worker's.
 */
export function readRateLimitRule(
  settings: NodeSettings,
  name: RateLimiterName
): RateLimitRule {
  const variable = name.replace(/_RATE_LIMITER$/, '_RATE_LIMIT_PER_MINUTE')
  const configured = settings[variable]
  const limit = configured ? Number(configured) : DEFAULT_PER_MINUTE[name]
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`${variable} must be a positive whole number`)
  }
  return { limit, periodSeconds: 60 }
}
