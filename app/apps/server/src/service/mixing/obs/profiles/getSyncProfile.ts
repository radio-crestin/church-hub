import { eq } from 'drizzle-orm'

import { listSyncProfiles } from './listSyncProfiles'
import { toSyncProfile } from './toSyncProfile'
import { getDatabase } from '../../../../db'
import { mixingObsSyncProfiles } from '../../../../db/schema/mixing-obs-sync'
import { MixingInputError } from '../../console/mixingErrors'
import type { SyncProfile } from '../types'

/** A saved profile by name, whatever its case; refuses with the saved names. */
export function getSyncProfile(name: string): SyncProfile {
  const row = getDatabase()
    .select()
    .from(mixingObsSyncProfiles)
    .where(eq(mixingObsSyncProfiles.id, name.trim().toLowerCase()))
    .get()
  if (row) return toSyncProfile(row)
  const saved = listSyncProfiles().map((p) => p.name)
  throw new MixingInputError(
    `No sync profile "${name}". Saved: ${saved.join(', ') || 'none'}.`,
  )
}
