import { type LackingSongSummary, listLackingSongs } from './lackingSongsStore'
import type { SongSource } from '../types'

/**
 * The songs a sync adds, or asks to: a source's new ones, and none of a
 * catalogue's, which are there for the user to pick from in Song discovery.
 */
export function songsToAdd(source: SongSource): LackingSongSummary[] {
  if (source.catalogue) return []
  return listLackingSongs(source).filter((song) => song.verdict === 'new')
}
