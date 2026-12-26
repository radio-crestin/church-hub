import { readChangedSongs, saveChangedSongs } from './changedSongsStore'
import type { ChangedSong } from './findChangedSongs'
import { importSourceSongs } from './importSourceSongs'
import { dropLackingSongs, readLackingSongs } from './lackingSongsStore'
import { songsToAdd } from './songsToAdd'
import type { SongRef, SongUpdatesHooks } from './types'
import { updateLibrarySongs } from './updateLibrarySongs'
import type { SongSource } from '../types'

/** Songs added at a time: about a tenth of a second, so saves hardly wait. */
export const SONGS_PER_WRITE = 50

/** Songs brought up to date at a time: each takes as long as a user's own save of it. */
export const UPDATES_PER_WRITE = 10

/** What was synced so far; still there when a check stops half-way. */
export interface SyncedSongs {
  added: SongRef[]
  updated: SongRef[]
}

/**
 * Syncs what a source's checks left waiting: adds its new songs (`waiting`),
 * some at a time, and brings the songs it changed up to date, unless
 * `withChanged` is false. A song changed here stays waiting, as a new version
 * the user may take; the songs the library has under another title stay for
 * Song discovery. Stopped anywhere, it goes on the next time: a song leaves the
 * waiting ones once it is saved.
 */
export async function applySourcePending(
  source: SongSource,
  synced: SyncedSongs,
  { rest, write, record, dealtWith }: SongUpdatesHooks,
  {
    waiting = songsToAdd(source).map((song) => song.id),
    withChanged = true,
  }: { waiting?: string[]; withChanged?: boolean } = {},
): Promise<void> {
  for (let i = 0; i < waiting.length; i += SONGS_PER_WRITE) {
    const ids = waiting.slice(i, i + SONGS_PER_WRITE)
    const songs = readLackingSongs(source.id, ids)
    const added = await write(() => {
      const saved = importSourceSongs(source, songs)
      record(source, { added: saved, updated: [] })
      return saved
    })
    synced.added.push(...added)
    dropLackingSongs(source.id, ids)
    dealtWith(ids.length)
    await rest()
  }
  if (!withChanged) return
  const isDue = (song: ChangedSong) => !song.edited
  for (;;) {
    const changed = readChangedSongs(source.id)
    const due = new Set(changed.filter(isDue).slice(0, UPDATES_PER_WRITE))
    if (due.size === 0) return
    const updated = await write(() => {
      const saved = updateLibrarySongs(source.id, [...due])
      record(source, { added: [], updated: saved })
      return saved
    })
    synced.updated.push(...updated)
    saveChangedSongs(
      source.id,
      changed.filter((song) => !due.has(song)),
    )
    dealtWith(due.size)
    await rest()
  }
}
