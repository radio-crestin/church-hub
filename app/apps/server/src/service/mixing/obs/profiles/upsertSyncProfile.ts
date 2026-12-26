import { toSyncProfile } from './toSyncProfile'
import { getDatabase } from '../../../../db'
import { mixingObsSyncProfiles } from '../../../../db/schema/mixing-obs-sync'
import { emitMixingEvent } from '../../mixingEvents'
import type { SyncProfile, SyncSettings } from '../types'

/** Saves a profile under its name (the one of the same name, whatever its case, is replaced). */
export function upsertSyncProfile(profile: {
  name: string
  scene: string | null
  settings: SyncSettings
  runId: string | null
}): SyncProfile {
  const name = profile.name.trim()
  const values = {
    name,
    sceneName: profile.scene,
    settings: JSON.stringify({
      audio: profile.settings.audio,
      other: profile.settings.other,
      cameras: profile.settings.cameras,
    }),
    runId: profile.runId,
    savedAt: new Date(),
  }
  const row = getDatabase()
    .insert(mixingObsSyncProfiles)
    .values({ id: name.toLowerCase(), ...values })
    .onConflictDoUpdate({ target: mixingObsSyncProfiles.id, set: values })
    .returning()
    .get()
  emitMixingEvent({ type: 'obs_sync' })
  return toSyncProfile(row)
}
