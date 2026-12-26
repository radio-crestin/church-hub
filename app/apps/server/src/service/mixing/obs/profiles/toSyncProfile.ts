import type { mixingObsSyncProfiles } from '../../../../db/schema/mixing-obs-sync'
import type { SyncProfile, SyncSettings } from '../types'

type Row = typeof mixingObsSyncProfiles.$inferSelect

/** A stored row as a profile. */
export function toSyncProfile(row: Row): SyncProfile {
  const settings = JSON.parse(row.settings) as SyncSettings
  return {
    name: row.name,
    scene: row.sceneName,
    audio: settings.audio,
    ...(settings.other && { other: settings.other }),
    cameras: settings.cameras,
    savedAt: row.savedAt.toISOString(),
    runId: row.runId,
  }
}
