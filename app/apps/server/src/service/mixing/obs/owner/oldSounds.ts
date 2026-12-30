import { getDatabaseId } from '../../../../utils/databaseId'
import { getSetting } from '../../../settings'

/** The sounds this Church Hub had in OBS before it marked them (app_settings, never synced). */
export const OLD_SOUNDS_KEY = 'obs_old_sounds'

/** Written once, by the update that began to mark them (db/migrations/remember-old-obs-sounds.ts). */
export interface OldSounds {
  /** Whose they are: a copy of this data, which has this too, is another Church Hub. */
  databaseId: string
  /** The ports its mixes were played on. */
  ports: number[]
  /** It made the input straight from the mixer. */
  straight: boolean
}

export function readOldSounds(): OldSounds | null {
  const value = getSetting('app_settings', OLD_SOUNDS_KEY)?.value
  if (!value) return null
  const old = JSON.parse(value) as OldSounds
  return old.databaseId === getDatabaseId() ? old : null
}
