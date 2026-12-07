import { eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { songs } from '../../db/schema'

/**
 * Records that someone edited the song by hand just now, as a save from the
 * song editor does, so the song shows as changed and its manual edit is kept.
 */
export function markSongManuallyEdited(songId: number): void {
  const now = new Date()
  getDatabase()
    .update(songs)
    .set({ lastManualEdit: now, updatedAt: now })
    .where(eq(songs.id, songId))
    .run()
}
