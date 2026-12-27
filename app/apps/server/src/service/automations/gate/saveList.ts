import { upsertSetting } from '../../settings'

/** Saves a list of names in this computer's settings. */
export function saveList(key: string, list: string[]): void {
  const result = upsertSetting('app_settings', {
    key,
    value: JSON.stringify(list),
  })
  if (!result.success) throw new Error(`Saving ${key} failed: ${result.error}`)
}
