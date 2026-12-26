import { getSetting } from '../../../../settings'
import type { ObsSoundSaved } from '../types'

/** Whose sound OBS plays on this computer (app_settings, never synced). */
export const OBS_SOUND_KEY = 'obs_sound'

export function readObsSound(): ObsSoundSaved {
  const value = getSetting('app_settings', OBS_SOUND_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<ObsSoundSaved>) : {}
  return {
    source: saved.source ?? null,
    hidden: saved.hidden ?? [],
    muted: saved.muted ?? [],
    waiting: saved.waiting ?? null,
    failed: saved.failed ?? null,
    before: saved.before ?? null,
  }
}
