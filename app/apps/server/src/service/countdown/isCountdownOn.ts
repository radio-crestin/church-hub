import { COUNTDOWN_SETTING } from './countdownSetting'
import { getSetting } from '../settings'

/** Whether the church turned the countdown on (Settings > Presentations). */
export function isCountdownOn(): boolean {
  return getSetting('app_settings', COUNTDOWN_SETTING)?.value === 'true'
}
