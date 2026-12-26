import { asc, isNull } from 'drizzle-orm'

import { buildSongTitleIndex } from './songTitleIndex'
import { suggestSongs } from './suggestSongs'
import { getDatabase } from '../../../db'
import { musicFiles, songMusicLinks } from '../../../db/schema'
import type { HeavyJob } from '../../heavy-work/types'
import { confirmedLinkOfFile } from '../linkedSongJoin'
import { getRejectedSongs } from '../songMusicLinks'
import type { SongSuggestion } from '../types'

/** Compares the music files without a song with every song of the library. */
export const findSongSuggestions: HeavyJob<null, SongSuggestion[]> = () => {
  const files = getDatabase()
    .select({
      id: musicFiles.id,
      path: musicFiles.path,
      filename: musicFiles.filename,
      title: musicFiles.title,
    })
    .from(musicFiles)
    .leftJoin(songMusicLinks, confirmedLinkOfFile)
    .where(isNull(songMusicLinks.id))
    .orderBy(asc(musicFiles.path))
    .all()
  return files.length === 0
    ? []
    : suggestSongs(files, buildSongTitleIndex(), getRejectedSongs())
}
