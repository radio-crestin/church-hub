import { getSetting, upsertSetting } from '../../settings'

/** This computer's switch (app_settings, never synced): the mix follows the service, or is paused. */
const KEY = 'mixing_following'

/** On unless the operator paused it. */
export function isFollowing(): boolean {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as { following: boolean }).following : true
}

export function saveFollowing(following: boolean): void {
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify({ following }),
  })
  if (!result.success) {
    throw new Error(`Saving the following switch failed: ${result.error}`)
  }
}
