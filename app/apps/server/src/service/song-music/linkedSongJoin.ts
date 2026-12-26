import { and, eq } from 'drizzle-orm'

import { musicFiles, songMusicLinks, songs } from '../../db/schema'

/** Joins a library file to its confirmed link, and that link to its song. */
export const confirmedLinkOfFile = and(
  eq(songMusicLinks.path, musicFiles.path),
  eq(songMusicLinks.status, 'confirmed'),
)
export const songOfLink = eq(songs.id, songMusicLinks.songId)

/** The linked song as a `LinkedSong`; null when the file has none. */
export const linkedSongColumns = { id: songs.id, title: songs.title }
