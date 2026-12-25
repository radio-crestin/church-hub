import { eq, sql } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { presentationState } from '../../../db/schema'
import { writeSoon } from '../../../db/writeSoon'

export type PresentationRow = Omit<typeof presentationState.$inferSelect, 'id'>

const NOTHING_PRESENTED: PresentationRow = {
  isPresenting: false,
  isHidden: false,
  currentSongSlideId: null,
  lastSongSlideId: null,
  temporaryContent: null,
  slideHighlights: null,
  updatedAt: 0,
}

/** What the screens show, once read (null: nothing was ever presented). */
let row: PresentationRow | null | undefined

/**
 * What the screens show. It lives in memory, and the database only keeps it
 * for the next start: a slide changes at once, whatever else is writing.
 */
export function readPresentationRow(): PresentationRow | null {
  if (row === undefined) {
    row =
      getDatabase()
        .select()
        .from(presentationState)
        .where(eq(presentationState.id, 1))
        .get() ?? null
  }
  return row
}

/** Changes what the screens show, now, and saves it a moment later. */
export function changePresentationRow(change: Partial<PresentationRow>): void {
  row = { ...(readPresentationRow() ?? NOTHING_PRESENTED), ...change }
  savePresentationRow()
}

/** Saves what the screens show: also after another database took its place. */
export function savePresentationRow(): void {
  if (!row) return
  const saved = {
    ...row,
    // A slide deleted meanwhile is none (the row points at song_slides).
    currentSongSlideId: existingSlide(row.currentSongSlideId),
    lastSongSlideId: existingSlide(row.lastSongSlideId),
  }
  writeSoon('presentation-state', () => {
    getDatabase()
      .insert(presentationState)
      .values({ ...saved, id: 1 })
      .onConflictDoUpdate({ target: presentationState.id, set: saved })
      .run()
  })
}

const existingSlide = (id: number | null) =>
  sql<number>`(SELECT id FROM song_slides WHERE id = ${id})`
