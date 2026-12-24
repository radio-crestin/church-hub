import { readChangedSongs, saveChangedSongs } from './changedSongsStore'
import { importSourceSongs } from './importSourceSongs'
import { dropLackingSongs, readLackingSongs } from './lackingSongsStore'
import { toSongSet } from './songSyncNotifications'
import { songsToAdd } from './songsToAdd'
import type { SourceSongChanges } from './types'
import { updateLibrarySongs } from './updateLibrarySongs'
import type { SongSource } from '../types'

/**
 * Syncs what a source's last check left waiting: adds its new songs and
 * brings the songs it changed up to date. A song changed here stays
 * waiting, as a new version the user may take; the songs the library has
 * under another title stay for Song discovery.
 */
export function applySourcePending(source: SongSource): SourceSongChanges {
  const waiting = songsToAdd(source).map((song) => song.id)
  const added = importSourceSongs(source, readLackingSongs(source.id, waiting))
  const changed = readChangedSongs(source.id)
  const updated = updateLibrarySongs(
    source.id,
    changed.filter((song) => !song.edited),
  )
  dropLackingSongs(source.id, waiting)
  saveChangedSongs(
    source.id,
    changed.filter((song) => song.edited),
  )
  return {
    sourceId: source.id,
    name: source.name,
    added: toSongSet(added),
    updated: toSongSet(updated),
  }
}
