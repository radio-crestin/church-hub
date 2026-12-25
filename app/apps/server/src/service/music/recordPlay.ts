import { eq, sql } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { musicFiles } from '../../db/schema'
import { writeSoon } from '../../db/writeSoon'

/** Counts a track's start, for its play count and "last played". */
export function recordPlay(fileId: number): void {
  const lastPlayedAt = new Date()
  writeSoon(`music-played-${fileId}-${lastPlayedAt.getTime()}`, () => {
    getDatabase()
      .update(musicFiles)
      .set({ playCount: sql`${musicFiles.playCount} + 1`, lastPlayedAt })
      .where(eq(musicFiles.id, fileId))
      .run()
  })
}
