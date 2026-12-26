import { eq } from 'drizzle-orm'

import type { TemporarySongContent } from './types'
import { getDatabase } from '../../db'
import { songCategories, songs } from '../../db/schema'
import { parseSongBackground } from '../songs/parseSongBackground'
import { resolveSongTitleParts } from '../songs/resolveSongTitleParts'

/** What the screens draw of a song besides its slides, as it is saved now. */
type SavedSongFields = { songUpdatedAt: number } & Pick<
  TemporarySongContent,
  | 'songId'
  | 'songUuid'
  | 'songUpdatedAt'
  | 'title'
  | 'displayTitle'
  | 'titleNumber'
  | 'keyLine'
  | 'background'
>

/**
 * A song's saved fields, or null when the library has no such song. Asked for
 * by its uuid where it is known: a restored library may have given its id to
 * another song.
 */
export function savedSongFields({
  songId,
  songUuid,
}: Pick<TemporarySongContent, 'songId' | 'songUuid'>): SavedSongFields | null {
  const song = getDatabase()
    .select({
      id: songs.id,
      uuid: songs.uuid,
      updatedAt: songs.updatedAt,
      title: songs.title,
      keyLine: songs.keyLine,
      background: songs.background,
      hymnNumber: songs.hymnNumber,
      sourceFilename: songs.sourceFilename,
      categoryName: songCategories.name,
    })
    .from(songs)
    .leftJoin(songCategories, eq(songCategories.id, songs.categoryId))
    .where(songUuid ? eq(songs.uuid, songUuid) : eq(songs.id, songId))
    .get()
  if (!song) return null
  const parts = resolveSongTitleParts(song)
  return {
    songId: song.id,
    songUuid: song.uuid,
    songUpdatedAt: Math.floor(song.updatedAt.getTime() / 1000),
    title: song.title,
    displayTitle: parts?.title,
    titleNumber: parts?.number,
    keyLine: song.keyLine,
    background: parseSongBackground(song.background),
  }
}
