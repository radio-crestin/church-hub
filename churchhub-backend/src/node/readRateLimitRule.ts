import {
  CHAT_CHURCH_APPENDS_PER_MINUTE,
  CHAT_USER_APPENDS_PER_DAY,
  CHAT_USER_APPENDS_PER_MINUTE,
} from '../chat/constants'
import type { NodeSettings, RateLimitRule } from './types'

const DAILY = /_DAILY_RATE_LIMITER$/
const DAY_SECONDS = 24 * 60 * 60

/** The Worker's rate-limit bindings (wrangler.toml), calls a minute (a day for the _DAILY ones). */
const DEFAULT_LIMITS = {
  SYNC_RATE_LIMITER: 3,
  PUBLIC_RATE_LIMITER: 120,
  LIBRARY_RATE_LIMITER: 5,
  BACKUP_RATE_LIMITER: 60,
  BACKUP_ACCOUNT_RATE_LIMITER: 30,
  // What people send with the app's Feedback button, a whole church behind one address.
  FEEDBACK_RATE_LIMITER: 5,
  FEEDBACK_DAILY_RATE_LIMITER: 50,
  // A whole congregation watches from one church Wi-Fi address.
  SHARED_SCREENS_RATE_LIMITER: 1200,
  // Each reads a church's whole list of videos: up to 768 KB opened and parsed.
  VIDEO_LISTS_RATE_LIMITER: 120,
  SIGNAL_RATE_LIMITER: 300,
  // The church PC's live changes and lease renewals, per device; streams per IP.
  LIVE_RATE_LIMITER: 600,
  // A device's chat calls: its messages, list calls and clears.
  CHAT_RATE_LIMITER: 300,
  // A church's chat messages, all its devices together.
  CHAT_CHURCH_RATE_LIMITER: CHAT_CHURCH_APPENDS_PER_MINUTE,
  // A member's chat messages, all their devices together (the PC: its own).
  CHAT_USER_RATE_LIMITER: CHAT_USER_APPENDS_PER_MINUTE,
  CHAT_USER_DAILY_RATE_LIMITER: CHAT_USER_APPENDS_PER_DAY,
}

export type RateLimiterName = keyof typeof DEFAULT_LIMITS

/**
 * A limiter's rule: `<name minus _RATE_LIMITER>_RATE_LIMIT_PER_MINUTE` from
 * the environment (e.g. SYNC_RATE_LIMIT_PER_MINUTE), or for a daily one
 * `<name minus _DAILY_RATE_LIMITER>_RATE_LIMIT_PER_DAY`, else the default.
 */
export function readRateLimitRule(
  settings: NodeSettings,
  name: RateLimiterName
): RateLimitRule {
  const daily = DAILY.test(name)
  const variable = daily
    ? name.replace(DAILY, '_RATE_LIMIT_PER_DAY')
    : name.replace(/_RATE_LIMITER$/, '_RATE_LIMIT_PER_MINUTE')
  const configured = settings[variable]
  const limit = configured ? Number(configured) : DEFAULT_LIMITS[name]
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`${variable} must be a positive whole number`)
  }
  return { limit, periodSeconds: daily ? DAY_SECONDS : 60 }
}
