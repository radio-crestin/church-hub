import { eq } from 'drizzle-orm'

import { getChordVersionSlides } from './getChordVersionSlides'
import { versionSlidesFrom } from './versionSlidesFrom'
import { getDatabase } from '../../db'
import { chordVersions } from '../../db/schema'
import type { ChordMapping } from '../songs/types'

interface UpsertChordVersionInput {
  /** Absent: a new version, starting from the song's default chords. */
  id?: number
  songId: number
  ownerUserId: number
  name?: string
  /** Chords for some of the song's slides, by slide id; the rest are kept. */
  chordsBySlideId?: Record<string, ChordMapping[] | null>
}

/** Creates or updates a chord version; returns its id. */
export function upsertChordVersion(input: UpsertChordVersionInput): number {
  const db = getDatabase()
  const now = new Date()
  const base = input.id ? getChordVersionSlides(input.id) : null
  const slides = JSON.stringify(
    versionSlidesFrom(input.songId, base, input.chordsBySlideId),
  )

  if (input.id) {
    db.update(chordVersions)
      .set({
        ...(input.name !== undefined && { name: input.name }),
        slides,
        updatedAt: now,
      })
      .where(eq(chordVersions.id, input.id))
      .run()
    return input.id
  }

  const row = db
    .insert(chordVersions)
    .values({
      songId: input.songId,
      ownerUserId: input.ownerUserId,
      name: input.name ?? '',
      slides,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: chordVersions.id })
    .get()
  return row.id
}
