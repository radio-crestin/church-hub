import { getSetting, upsertSetting } from '../../../settings'

/** Whether local backups also copy the recordings' audio (app_settings: big, this PC's choice). Off by default. */
const KEY = 'mixing_recordings_backup_audio'

export function getBackupAudio(): boolean {
  return getSetting('app_settings', KEY)?.value === 'true'
}

export function setBackupAudio(on: boolean): void {
  const result = upsertSetting('app_settings', { key: KEY, value: String(on) })
  if (!result.success) {
    throw new Error(`Saving the backup choice failed: ${result.error}`)
  }
}
