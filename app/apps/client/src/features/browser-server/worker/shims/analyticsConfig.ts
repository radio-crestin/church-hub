import type { AnalyticsConfig } from '../../../../../../server/src/service/analytics/types'
import {
  getSetting,
  upsertSetting,
} from '../../../../../../server/src/service/settings/settings'

/**
 * `service/analytics/analyticsConfig.ts` in the browser build: a browser
 * has no file next to its database, so the usage-data choice is a setting
 * of this device's own (not one of SYNCED_SETTING_KEYS), and an opt-out
 * holds after a reload. The server's PostHog does nothing here (posthog-node
 * is stubbed); the app's reads this choice (GET /api/analytics).
 */
const KEY = 'usage_data'

/** No church computer here: every request is the device's own, and it answers for itself in its own storage. */
export const CHURCH_COMPUTER_ANSWERS = false

function save(config: AnalyticsConfig) {
  return upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(config),
  })
}

export function getAnalyticsConfig(): AnalyticsConfig {
  const saved = getSetting('app_settings', KEY)?.value
  if (saved) return JSON.parse(saved) as AnalyticsConfig
  // The switch is on by default, as on the PC (each device still asks its
  // own user first); the id is random, tied to nothing.
  const fresh = { enabled: true, installId: crypto.randomUUID() }
  save(fresh)
  return fresh
}

export function upsertAnalyticsEnabled(enabled: boolean): AnalyticsConfig {
  const config = { ...getAnalyticsConfig(), enabled }
  const saved = save(config)
  if (!saved.success) {
    throw new Error(`The usage data choice was not saved: ${saved.error}`)
  }
  return config
}

/** No church computer runs here: its answer is refused before this (CHURCH_COMPUTER_ANSWERS). */
export function upsertComputerAnswer(): AnalyticsConfig {
  throw new Error('The browser server has no church computer to answer for')
}
