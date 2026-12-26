import { eq, sql } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { presentationState } from '../../../db/schema'
import { saveBeforeAnswer, writeSoon } from '../../../db/writeSoon'

export type PresentationRow = Omit<typeof presentationState.$inferSelect, 'id'>

/** 1: what the screens show. 2: the slide a crash interrupted, kept beside it. */
type RowId = 1 | 2

/** A row as the last start, or the one before it, left it. */
export function readStoredRow(id: RowId): PresentationRow | null {
  return (
    getDatabase()
      .select()
      .from(presentationState)
      .where(eq(presentationState.id, id))
      .get() ?? null
  )
}

/**
 * Saves a row before the request is answered, or deletes it (null): after a
 * crash the slide offered is the one that was shown. Only a heavy job writing
 * right then puts it off, until after that piece. Rows stored in the same
 * moment are saved together: a crash never finds one without the other.
 */
export function storeRow(id: RowId, row: PresentationRow | null): void {
  writeSoon(`presentation-state-${id}`, () => {
    if (!row) {
      getDatabase()
        .delete(presentationState)
        .where(eq(presentationState.id, id))
        .run()
      return
    }
    const saved = {
      ...row,
      id,
      // A slide deleted meanwhile is none (the row points at song_slides).
      currentSongSlideId: existingSlide(row.currentSongSlideId),
      lastSongSlideId: existingSlide(row.lastSongSlideId),
    }
    getDatabase()
      .insert(presentationState)
      .values(saved)
      .onConflictDoUpdate({ target: presentationState.id, set: saved })
      .run()
  })
  saveBeforeAnswer()
}

const existingSlide = (id: number | null) =>
  sql<number>`(SELECT id FROM song_slides WHERE id = ${id})`
