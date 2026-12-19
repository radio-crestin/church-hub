import { asc, eq } from 'drizzle-orm'

import { chordsForSlide } from './chordsForSlide'
import { parseVersionSlides } from './parseVersionSlides'
import type { ChordVersion } from './types'
import { getDatabase } from '../../db'
import { chordVersions, users } from '../../db/schema'
import { getSlidesBySongId } from '../songs/song-slides'

const seconds = (date: Date) => Math.floor(date.getTime() / 1000)

/**
 * A song's chord versions, oldest first, each with its chords laid on the
 * song's slides as they are now. With `versionId`, only that one.
 */
export function listChordVersions(
  songId: number,
  versionId?: number,
): ChordVersion[] {
  const slides = getSlidesBySongId(songId)
  return getDatabase()
    .select({
      id: chordVersions.id,
      songId: chordVersions.songId,
      ownerUserId: chordVersions.ownerUserId,
      ownerName: users.name,
      name: chordVersions.name,
      slides: chordVersions.slides,
      createdAt: chordVersions.createdAt,
      updatedAt: chordVersions.updatedAt,
    })
    .from(chordVersions)
    .innerJoin(users, eq(users.id, chordVersions.ownerUserId))
    .where(eq(chordVersions.songId, songId))
    .orderBy(asc(chordVersions.id))
    .all()
    .filter((row) => versionId === undefined || row.id === versionId)
    .map((row) => {
      const versionSlides = parseVersionSlides(row.slides)
      return {
        id: row.id,
        songId: row.songId,
        ownerUserId: row.ownerUserId,
        ownerName: row.ownerName,
        name: row.name,
        chordsBySlideId: Object.fromEntries(
          slides.map((slide, index) => [
            String(slide.id),
            chordsForSlide(versionSlides, slide, index),
          ]),
        ),
        createdAt: seconds(row.createdAt),
        updatedAt: seconds(row.updatedAt),
      }
    })
}
