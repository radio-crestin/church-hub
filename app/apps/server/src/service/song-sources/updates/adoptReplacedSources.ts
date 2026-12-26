import { type KeptSong, readKeptSongs } from './keptSongsStore'
import { removeSourceCaches, writeSourceCache } from './sourceCacheFile'
import type { SongUpdatesHooks } from './types'
import { relinkSourceSongs } from '../../songs'
import type { SongSource } from '../types'

/**
 * Takes over what belonged to the sources this one replaces: the library
 * songs they gave, and the versions the user turned down. Done at every
 * check; once taken over, there is nothing left to do.
 */
export async function adoptReplacedSources(
  { id, replaces = [] }: SongSource,
  write: SongUpdatesHooks['write'],
): Promise<void> {
  if (replaces.length === 0) return
  await write(() => relinkSourceSongs(replaces, id))
  for (const oldId of replaces) {
    const kept: KeptSong[] = readKeptSongs(oldId)
    if (kept.length > 0) {
      writeSourceCache('kept', id, [...readKeptSongs(id), ...kept])
    }
    removeSourceCaches(oldId)
  }
}
