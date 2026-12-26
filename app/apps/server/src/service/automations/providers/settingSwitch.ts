import { broadcastSettingsUpdated } from '../../../websocket'
import { getSetting, upsertSetting } from '../../settings'

/** An on/off app setting. */
export const isSettingOn = (key: string) =>
  getSetting('app_settings', key)?.value === 'true'

/** Saves it as Settings does: every open page hears of it. */
export function saveSettingSwitch(key: string, on: boolean): void {
  const result = upsertSetting('app_settings', { key, value: String(on) })
  if (!result.success) throw new Error(`Saving ${key} failed: ${result.error}`)
  broadcastSettingsUpdated('app_settings', key)
}
