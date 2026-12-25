import { asc, isNull } from 'drizzle-orm'

import { buildSongTitleIndex } from './songTitleIndex'
import { suggestSongs } from './suggestSongs'
import { getDatabase, getRawDatabase } from '../../../db'
import { musicFiles, songMusicLinks } from '../../../db/schema'
import { confirmedLinkOfFile } from '../linkedSongJoin'
import { getRejectedSongs } from '../songMusicLinks'
import type { SongSuggestion } from '../types'

let last: { version: string; suggestions: SongSuggestion[] } | null = null

/** Changes with the songs, the library's files and their links. */
function libraryVersion(): string {
  const row = getRawDatabase()
    .query<{ version: string }, []>(`
      SELECT json_array(
        (SELECT json_array(count(*), max(updated_at)) FROM songs),
        (SELECT json_array(count(*), max(id)) FROM music_files),
        (SELECT json_array(count(*), sum(status = 'confirmed'), max(updated_at))
           FROM song_music_links)
      ) AS version`)
    .get()
  return row?.version ?? ''
}

/** The song each file of the library without one seems to play. */
export function getSongSuggestions(): SongSuggestion[] {
  const version = libraryVersion()
  if (last?.version === version) return last.suggestions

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
  const suggestions =
    files.length === 0
      ? []
      : suggestSongs(files, buildSongTitleIndex(), getRejectedSongs())
  last = { version, suggestions }
  return suggestions
}
