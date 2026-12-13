import { SyncError } from '../../sync/SyncError'
import type { Bindings } from '../../types'

const TELNYX_EMAIL_URL = 'https://api.telnyx.com/v2/email_messages'
/** The emails a day this backend sends at most, the alert included. */
const DEFAULT_DAILY_LIMIT = 100

/** How this backend sends email: Telnyx, from one address, so many a day. */
export interface EmailSettings {
  apiKey: string
  /** TELNYX_API_URL: a test's stand-in for Telnyx's Email API. */
  apiUrl: string
  from: string
  /** Where the one alert a day goes when the limit is reached (never committed: an env var). */
  alertTo: string | null
  dailyLimit: number
}

/** Whether email sign-in codes can go out here: Telnyx's key and the sender. */
export const isEmailConfigured = (env: Bindings): boolean =>
  Boolean(env.TELNYX_API_KEY && env.EMAIL_FROM)

/** The settings, or 503 not_configured. */
export function emailSettings(env: Bindings): EmailSettings {
  if (!env.TELNYX_API_KEY || !env.EMAIL_FROM) {
    throw new SyncError(503, 'not_configured', 'Email sign-in is not configured')
  }
  const limit = Number(env.EMAIL_DAILY_LIMIT)
  return {
    apiKey: env.TELNYX_API_KEY,
    apiUrl: env.TELNYX_API_URL || TELNYX_EMAIL_URL,
    from: env.EMAIL_FROM,
    alertTo: env.ADMIN_ALERT_EMAIL || null,
    dailyLimit: Number.isInteger(limit) && limit >= 3 ? limit : DEFAULT_DAILY_LIMIT,
  }
}
