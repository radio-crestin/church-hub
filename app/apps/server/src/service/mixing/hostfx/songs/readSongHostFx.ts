import { eq } from 'drizzle-orm'

import type { SongHostFx } from './types'
import { getDatabase } from '../../../../db'
import { mixingSongHostFx } from '../../../../db/schema/mixing'

/** What was saved with a song, or null. */
export function readSongHostFx(songId: string): SongHostFx | null {
  const row = getDatabase()
    .select()
    .from(mixingSongHostFx)
    .where(eq(mixingSongHostFx.songId, songId))
    .get()
  if (!row) return null
  return {
    songId: row.songId,
    slots: JSON.parse(row.slots),
    savedAt: row.savedAt.getTime(),
  }
}
