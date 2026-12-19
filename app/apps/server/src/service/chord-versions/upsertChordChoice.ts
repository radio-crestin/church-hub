import { getDatabase } from '../../db'
import { userChordChoices } from '../../db/schema'

/** Remembers the version a user picked for a song (null: its default). */
export function upsertChordChoice(
  userId: number,
  songId: number,
  chordVersionId: number | null,
): void {
  const now = new Date()
  getDatabase()
    .insert(userChordChoices)
    .values({ userId, songId, chordVersionId, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [userChordChoices.userId, userChordChoices.songId],
      set: { chordVersionId, updatedAt: now },
    })
    .run()
}
