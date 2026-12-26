import { readLackingSongs } from './songSourcesApi'
import type { LackingEntry, LackingSong } from '../types'

/**
 * Lacking songs of one source in full, by their tempId: the ones already
 * here as they are, the others from the server.
 */
export async function lackingSongsInFull(
  sourceId: string,
  entries: LackingEntry[],
): Promise<Map<string, LackingSong>> {
  const found = new Map<string, LackingSong>()
  const missing = new Map<string, string>()
  for (const { tempId, songId, song } of entries) {
    if (song) found.set(tempId, song)
    else missing.set(songId, tempId)
  }
  if (missing.size === 0) return found
  for (const song of await readLackingSongs(sourceId, [...missing.keys()])) {
    const tempId = missing.get(song.id)
    if (!tempId) continue
    found.set(tempId, {
      candidate: {
        tempId,
        parsed: song.parsed,
        sourceFilename: song.sourceFilename,
      },
      similar: song.similar,
    })
  }
  return found
}
