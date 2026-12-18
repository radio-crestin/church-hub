import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { userChordChoices } from '../../db/schema'

/** The version a user last picked for a song; null is its default chords. */
export function getChordChoice(userId: number, songId: number): number | null {
  return (
    getDatabase()
      .select({ chordVersionId: userChordChoices.chordVersionId })
      .from(userChordChoices)
      .where(
        and(
          eq(userChordChoices.userId, userId),
          eq(userChordChoices.songId, songId),
        ),
      )
      .get()?.chordVersionId ?? null
  )
}
