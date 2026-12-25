import { type LackingSongSummary, listLackingSongs } from './lackingSongsStore'
import { getOffSourceIds } from './sourceUpdatesStore'
import type { SongSource } from '../types'

/** The songs a sync adds, or asks to: a source's new ones, none of one turned off. */
export function songsToAdd(source: SongSource): LackingSongSummary[] {
  if (getOffSourceIds().includes(source.id)) return []
  return listLackingSongs(source, 'new')
}
