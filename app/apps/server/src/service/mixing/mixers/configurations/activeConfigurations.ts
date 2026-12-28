import { getSetting, upsertSetting } from '../../../settings'
import { emitMixingEvent } from '../../mixingEvents'
import type { ActiveConfiguration } from '../types'

/** The configuration each mixer is on, by mixer id (app_settings, never synced: this computer's mixers). */
const KEY = 'mixing_mixer_configs'

export function listActiveConfigurations(): Record<
  string,
  ActiveConfiguration
> {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as Record<string, ActiveConfiguration>) : {}
}

/** Puts a mixer on a configuration from now (null: on none), `unwritten` values of it still to write, and tells the Mixing pages. */
export function upsertActiveConfiguration(
  mixerId: string,
  configId: number | null,
  unwritten = 0,
): void {
  const { [mixerId]: _, ...rest } = listActiveConfigurations()
  const next =
    configId === null
      ? rest
      : { ...rest, [mixerId]: { configId, appliedAt: Date.now(), unwritten } }
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the mixer's configuration failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'mixers' })
}
