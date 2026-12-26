import type { ChangedSong } from './findChangedSongs'
import { readSourceCache, writeSourceCache } from './sourceCacheFile'

/**
 * Keeps the library songs a source changed while syncing without approval
 * is off, until the user syncs them.
 */
export function saveChangedSongs(sourceId: string, songs: ChangedSong[]): void {
  writeSourceCache('changed', sourceId, songs)
}

/** Takes the place of what was kept of one part of the source, leaving the others'. */
export function saveChangedSongsOfPart(
  sourceId: string,
  part: string,
  songs: ChangedSong[],
): void {
  const kept = readChangedSongs(sourceId)
  if (songs.length === 0 && kept.length === 0) return
  const others = kept.filter((song) => (song.part ?? '') !== part)
  saveChangedSongs(sourceId, [
    ...others,
    ...songs.map((song) => ({ ...song, part })),
  ])
}

export function readChangedSongs(sourceId: string): ChangedSong[] {
  return readSourceCache<ChangedSong>('changed', sourceId)
}
