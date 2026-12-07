import { eq } from 'drizzle-orm'

import { expandSongSlidesWithChoruses } from './expand-song-slides'
import type { TemporarySongContent } from './types'
import { getDatabase } from '../../db'
import { songSlides } from '../../db/schema'
import { parseStyleOverrides } from '../songs/song-slides'

export type PresentedSongSlide = TemporarySongContent['slides'][number]

function parseChords(chords: unknown) {
  if (!chords) return null
  try {
    return typeof chords === 'string' ? JSON.parse(chords) : chords
  } catch {
    return null
  }
}

/**
 * A song's slides as the projection shows them: choruses repeated between
 * verses (V1 C1 V2 C1…), each with its chords and per-slide styling. Empty
 * for a song without slides. Shared screens build the same, ahead of time,
 * for a program's coming songs.
 */
export function presentedSongSlides(songId: number): PresentedSongSlide[] {
  const slides = getDatabase()
    .select({
      id: songSlides.id,
      content: songSlides.content,
      chords: songSlides.chords,
      sortOrder: songSlides.sortOrder,
      label: songSlides.label,
      styleOverrides: songSlides.styleOverrides,
    })
    .from(songSlides)
    .where(eq(songSlides.songId, songId))
    .orderBy(songSlides.sortOrder)
    .all()

  return expandSongSlidesWithChoruses(slides).map((slide, index) => {
    // Expanded slides reference the original rows: a repeated chorus carries
    // the chords and styling the operator gave it.
    const original = slides.find((row) => row.id === slide.id)
    return {
      id: slide.id,
      content: slide.content,
      chords: parseChords(original?.chords),
      sortOrder: index,
      styleOverrides: parseStyleOverrides(original?.styleOverrides ?? null),
    }
  })
}
