import { asc, eq, inArray } from 'drizzle-orm'

import { confirmedLinkOfFile } from './linkedSongJoin'
import { getSongSuggestions } from './suggest/getSongSuggestions'
import { getMusicTiming } from './timing/getMusicTiming'
import type { SongMusicFile } from './types'
import { getDatabase } from '../../db'
import { musicFiles, songMusicLinks } from '../../db/schema'
import { createLogger } from '../../utils/logger'

const logger = createLogger('song-music')

/** The library's files that play a song, then the ones that may. */
export async function getSongMusic(songId: number): Promise<SongMusicFile[]> {
  const db = getDatabase()
  const linked = db
    .select({ file: musicFiles })
    .from(musicFiles)
    .innerJoin(songMusicLinks, confirmedLinkOfFile)
    .where(eq(songMusicLinks.songId, songId))
    .orderBy(asc(musicFiles.path))
    .all()
  const suggested = new Map(
    (await getSongSuggestions())
      .filter((suggestion) => suggestion.song.id === songId)
      .map((suggestion) => [suggestion.fileId, suggestion.reason]),
  )
  const possible = db
    .select()
    .from(musicFiles)
    .where(inArray(musicFiles.id, [...suggested.keys()]))
    .orderBy(asc(musicFiles.path))
    .all()

  const describe = ({
    id,
    filename,
    format,
    duration,
  }: typeof musicFiles.$inferSelect) => ({
    fileId: id,
    filename,
    format,
    durationSeconds: duration,
  })
  return [
    ...(await Promise.all(
      linked.map(async ({ file }) => ({
        ...describe(file),
        // A file moved or damaged on disk stays listed, to be taken off.
        timing: await getMusicTiming(file).catch((error) => {
          logger.warning(`No verse times for ${file.path}: ${error}`)
          return null
        }),
        suggestedBy: null,
      })),
    )),
    ...possible.map((file) => ({
      ...describe(file),
      timing: null,
      suggestedBy: suggested.get(file.id) ?? null,
    })),
  ]
}
