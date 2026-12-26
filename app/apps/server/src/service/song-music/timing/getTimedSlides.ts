import { asc, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { songSlides } from '../../../db/schema'
import { expandSongSlidesWithChoruses } from '../../presentation/expand-song-slides'
import { slidePlainText } from '../../song-bookmarks/slidePlainText'
import type { TimedSlide } from '../../verse-timing'

/** The song's slides in the order the screens show them, as plain text. */
export function getTimedSlides(songId: number): TimedSlide[] {
  const slides = getDatabase()
    .select()
    .from(songSlides)
    .where(eq(songSlides.songId, songId))
    .orderBy(asc(songSlides.sortOrder))
    .all()
  return expandSongSlidesWithChoruses(slides).map(({ label, content }) => ({
    label: label ?? null,
    text: slidePlainText(content),
  }))
}
