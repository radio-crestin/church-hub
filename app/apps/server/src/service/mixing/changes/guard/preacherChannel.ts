import { deleteSetting, getSetting, upsertSetting } from '../../../settings'

/** The channel the preacher speaks on (app_settings, this computer's console): automation never mutes or lowers it. */
const KEY = 'mixing_preacher_channel'

export function getPreacherChannel(): number | null {
  const value = getSetting('app_settings', KEY)?.value
  return value ? Number(value) : null
}

export function setPreacherChannel(channel: number | null): void {
  if (channel === null) {
    deleteSetting('app_settings', KEY)
    return
  }
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: String(channel),
  })
  if (!result.success) {
    throw new Error(`Saving the preacher's channel failed: ${result.error}`)
  }
}
