import { getSetting } from '../../../settings'
import { defaultBroadcastConfig, LIVE_DEFAULTS } from '../defaults'
import type { BroadcastConfig, BroadcastSaved } from '../types'

/** This computer's broadcast mix (app_settings, never synced: its card and ports are this computer's). */
export const BROADCAST_KEY = 'mixing_broadcast'

/** The saved broadcast mix, or a new one; fields a newer version added take their defaults. */
export function readBroadcast(): BroadcastSaved {
  const value = getSetting('app_settings', BROADCAST_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<BroadcastSaved>) : {}
  const fresh = defaultBroadcastConfig()
  const config: Partial<BroadcastConfig> = saved.config ?? {}
  return {
    config: {
      ...fresh,
      ...config,
      detect: { ...fresh.detect, ...config.detect },
      rules: { ...fresh.rules, ...config.rules },
      output: { ...fresh.output, ...config.output },
    },
    live: { ...LIVE_DEFAULTS, ...saved.live },
  }
}
