import { toSyncProfile } from './toSyncProfile'
import { getDatabase } from '../../../../db'
import { mixingObsSyncProfiles } from '../../../../db/schema/mixing-obs-sync'
import type { SyncProfile } from '../types'

/** Every saved camera sync profile, by name. */
export function listSyncProfiles(): SyncProfile[] {
  return getDatabase()
    .select()
    .from(mixingObsSyncProfiles)
    .all()
    .map(toSyncProfile)
    .sort((a, b) => a.name.localeCompare(b.name))
}
