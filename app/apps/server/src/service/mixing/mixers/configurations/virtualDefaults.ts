import { getSetting, upsertSetting } from '../../../settings'
import type { VirtualSettings } from '../virtual/virtualSections'

/** Each virtual mixer's default configuration, by mixer id (app_settings, never synced: this computer's mixers). */
const KEY = 'mixing_virtual_default_configs'

export function listVirtualDefaults(): Record<string, VirtualSettings> {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as Record<string, VirtualSettings>) : {}
}

export function upsertVirtualDefault(
  mixerId: string,
  settings: VirtualSettings,
): void {
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify({ ...listVirtualDefaults(), [mixerId]: settings }),
  })
  if (!result.success) {
    throw new Error(`Saving the default configuration failed: ${result.error}`)
  }
}
