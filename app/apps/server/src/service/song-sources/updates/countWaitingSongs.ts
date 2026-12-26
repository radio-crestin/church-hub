import { readChangedSongs } from './changedSongsStore'
import { listLackingSongs } from './lackingSongsStore'
import { getOffSourceIds } from './sourceUpdatesStore'
import type { SourceUpdate } from './types'
import type { SongSource } from '../types'

/** What a source has waiting now: for the user's approval, or for review in Song discovery. */
export function countWaitingSongs(
  source: SongSource,
): Pick<SourceUpdate, 'newCount' | 'similarCount' | 'changedCount'> {
  const lacking = listLackingSongs(source)
  // As songsToAdd: none of a source turned off.
  const newCount = getOffSourceIds().includes(source.id)
    ? 0
    : lacking.filter((song) => song.verdict === 'new').length
  return {
    newCount,
    similarCount: lacking.length - newCount,
    changedCount: readChangedSongs(source.id).length,
  }
}
