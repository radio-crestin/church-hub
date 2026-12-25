import { readChangedSongs, saveChangedSongs } from './changedSongsStore'
import { importSourceSongs } from './importSourceSongs'
import { dropLackingSongs, readLackingSongs } from './lackingSongsStore'
import { songsToAdd } from './songsToAdd'
import type { SongRef, SongUpdatesHooks } from './types'
import { updateLibrarySongs } from './updateLibrarySongs'
import type { SongSource } from '../types'

/** Songs written at a time: one bulk write each, short enough that nothing else waits. */
export const SONGS_PER_WRITE = 250

/** What was synced so far; still there when a check stops half-way. */
export interface SyncedSongs {
  added: SongRef[]
  updated: SongRef[]
}

/**
 * Syncs what a source's checks left waiting: adds its new songs (`waiting`),
 * in bulk, and brings the songs it changed up to date. A song changed here
 * stays waiting, as a new version the user may take; the songs the library
 * has under another title stay for Song discovery.
 */
export async function applySourcePending(
  source: SongSource,
  synced: SyncedSongs,
  rest: SongUpdatesHooks['rest'],
  waiting: string[] = songsToAdd(source).map((song) => song.id),
): Promise<void> {
  for (let i = 0; i < waiting.length; i += SONGS_PER_WRITE) {
    const ids = waiting.slice(i, i + SONGS_PER_WRITE)
    const songs = readLackingSongs(source.id, ids)
    synced.added.push(...importSourceSongs(source, songs))
    dropLackingSongs(source.id, ids)
    await rest()
  }
  const changed = readChangedSongs(source.id)
  const due = changed.filter((song) => !song.edited)
  if (due.length === 0) return
  for (let i = 0; i < due.length; i += SONGS_PER_WRITE) {
    const songs = due.slice(i, i + SONGS_PER_WRITE)
    synced.updated.push(...updateLibrarySongs(source.id, songs))
    const left = new Set(due.slice(i + SONGS_PER_WRITE))
    saveChangedSongs(
      source.id,
      changed.filter((song) => song.edited || left.has(song)),
    )
    await rest()
  }
}
