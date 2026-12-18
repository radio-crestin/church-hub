import { eq } from 'drizzle-orm'

import { getSyncProfile } from './getSyncProfile'
import { getDatabase } from '../../../../db'
import { mixingObsSyncProfiles } from '../../../../db/schema/mixing-obs-sync'
import { emitMixingEvent } from '../../mixingEvents'

/** Removes a saved profile (OBS is not changed); refuses an unknown name. Returns its name. */
export function deleteSyncProfile(name: string): string {
  const profile = getSyncProfile(name)
  getDatabase()
    .delete(mixingObsSyncProfiles)
    .where(eq(mixingObsSyncProfiles.id, profile.name.toLowerCase()))
    .run()
  emitMixingEvent({ type: 'obs_sync' })
  return profile.name
}
