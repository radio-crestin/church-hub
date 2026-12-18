import { eq } from 'drizzle-orm'

import { expandSongSlidesWithChoruses } from './expand-song-slides'
import type { TemporarySongContent } from './types'
import { getDatabase } from '../../db'
import { songSlides } from '../../db/schema'
import { chordsForSlide } from '../chord-versions/chordsForSlide'
import { getChordVersionSlides } from '../chord-versions/getChordVersionSlides'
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
 * for a program's coming songs. With `chordVersionId`, that version's chords
 * instead of the song's default ones (the default when it is gone).
 */
export function presentedSongSlides(
  songId: number,
  chordVersionId?: number | null,
): PresentedSongSlide[] {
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
  const version = chordVersionId ? getChordVersionSlides(chordVersionId) : null
  const chordsOf = (row: (typeof slides)[number] | undefined) => {
    if (!row) return null
    if (!version) return parseChords(row.chords)
    return chordsForSlide(version, row, slides.indexOf(row))
  }

  return expandSongSlidesWithChoruses(slides).map((slide, index) => {
    // Expanded slides reference the original rows: a repeated chorus carries
    // the chords and styling the operator gave it.
    const original = slides.find((row) => row.id === slide.id)
    return {
      id: slide.id,
      content: slide.content,
      chords: chordsOf(original),
      sortOrder: index,
      styleOverrides: parseStyleOverrides(original?.styleOverrides ?? null),
    }
  })
}
