import { eq } from 'drizzle-orm'

import { getDatabase, getRawDatabase } from '../../db'
import { scheduleItems } from '../../db/schema/schedules'
import { songs } from '../../db/schema/songs'
import { toErrorMessage } from '../../utils/toErrorMessage'
import { detachLibrarySongs } from '../mixing/performers/detachLibrarySongs'
import { moveSongMusic } from '../song-music/songMusicLinks'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(`[${level.toUpperCase()}] [songs] ${message}`)
}

export interface ReplaceSongReferencesResult {
  success: boolean
  scheduleItemsUpdated: number
  error?: string
}

/**
 * Completes song replacement by updating all references from oldSongId to newSongId,
 * then deleting the old song.
 */
export function completeSongReplacement(
  oldSongId: number,
  newSongId: number,
): ReplaceSongReferencesResult {
  try {
    log('info', `Completing song replacement: ${oldSongId} -> ${newSongId}`)

    const rawDb = getRawDatabase()

    // Use a transaction to ensure atomicity
    const result = rawDb.transaction(() => {
      const db = getDatabase()

      // Update schedule items
      const scheduleItemsUpdated = db
        .update(scheduleItems)
        .set({ songId: newSongId })
        .where(eq(scheduleItems.songId, oldSongId))
        .returning({ id: scheduleItems.id })
        .all().length

      log('info', `Updated ${scheduleItemsUpdated} schedule items`)

      moveSongMusic(oldSongId, newSongId)

      // A band's song linked to it keeps its title, key and tempo, sound-only.
      detachLibrarySongs(eq(songs.id, oldSongId))

      // Delete the old song (slides will cascade delete)
      db.delete(songs).where(eq(songs.id, oldSongId)).run()

      log('info', `Deleted old song: ${oldSongId}`)

      return { scheduleItemsUpdated }
    })()

    return {
      success: true,
      scheduleItemsUpdated: result.scheduleItemsUpdated,
    }
  } catch (error) {
    const message = toErrorMessage(error)
    log('error', `Failed to complete song replacement: ${message}`)
    return {
      success: false,
      scheduleItemsUpdated: 0,
      error: message,
    }
  }
}
