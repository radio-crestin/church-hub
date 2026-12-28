import { getSetting } from '../../../settings'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { defaultBroadcastConfig, LIVE_DEFAULTS } from '../defaults'
import type { BroadcastConfig, BroadcastSaved } from '../types'

/** Where a virtual mixer's mix is saved (app_settings, never synced: its cards and ports are this computer's). */
export const broadcastKey = (mixerId: string) =>
  mixerId === VIRTUAL_MIXER_ID
    ? 'mixing_broadcast'
    : `mixing_broadcast:${mixerId}`

/**
 * A virtual mixer's saved mix (the one that plays, when none is named), or a new one; fields a newer version added
 * take their defaults.
 */
export function readBroadcast(mixerId = playingMixerId()): BroadcastSaved {
  const value = getSetting('app_settings', broadcastKey(mixerId))?.value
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
