import type { SyncedSongs } from './applySourcePending'
import { readChangedSongs } from './changedSongsStore'
import { songsToAdd } from './songsToAdd'
import { getOffSourceIds } from './sourceUpdatesStore'
import type { SongRef, SongSet, SongSyncData, SourceSongChanges } from './types'
import {
  deleteNotificationsOfKind,
  listNotifications,
  upsertNotification,
} from '../../notifications'
import { listSongSources } from '../listSongSources'
import type { SongSource } from '../types'

/** A notification names this many songs per source and kind, then counts. */
const MAX_NAMED = 100

function toSongSet(songs: SongRef[]): SongSet {
  return { count: songs.length, songs: songs.slice(0, MAX_NAMED) }
}

/** What a check synced from a source, as the notifications tell it. */
const toChanges = (
  source: SongSource,
  synced: SyncedSongs,
): SourceSongChanges => ({
  sourceId: source.id,
  name: source.name,
  added: toSongSet(synced.added),
  updated: toSongSet(synced.updated),
})

/** Two sets of songs, one after the other. */
const together = (a: SongSet, b: SongSet): SongSet => ({
  count: a.count + b.count,
  songs: [...a.songs, ...b.songs].slice(0, MAX_NAMED),
})

const hasChanges = (s: SourceSongChanges) =>
  s.added.count > 0 || s.updated.count > 0

/**
 * "The sync added and updated these songs": told with each write, in it, in
 * the run's one notification (`id`). So it is right wherever the run is
 * stopped, and goes on when it is started again.
 */
export function recordSyncedSongs(
  id: string,
  source: SongSource,
  synced: SyncedSongs,
): void {
  const now = toChanges(source, synced)
  if (!hasChanges(now)) return
  const told = listNotifications().find((n) => n.id === id)
  const sources = (told?.data as SongSyncData | undefined)?.sources ?? []
  const before = sources.find((told) => told.sourceId === source.id)
  if (before) {
    before.added = together(before.added, now.added)
    before.updated = together(before.updated, now.updated)
  } else {
    sources.push(now)
  }
  upsertNotification({ id, kind: 'songs-synced', data: { sources } })
}

/** Each source's songs waiting for the user's approval. */
function pendingChanges(): SourceSongChanges[] {
  const off = new Set(getOffSourceIds())
  const sources = listSongSources().filter((source) => !off.has(source.id))
  return sources.map((source) => ({
    sourceId: source.id,
    name: source.name,
    added: toSongSet(songsToAdd(source).map(({ title }) => ({ title }))),
    updated: toSongSet(
      readChangedSongs(source.id).map(({ songId, song }) => ({
        id: songId,
        title: song.parsed.title,
      })),
    ),
  }))
}

/**
 * The one "songs waiting for your approval" notification, matching what
 * waits now: a new one when a check found other songs, none when nothing
 * waits. `fewer`: only some of them are left (the user imported, updated
 * or kept some), so it is updated where it is, if still there, and never
 * pops up again.
 */
export function refreshPendingNotification(fewer = false): void {
  const sources = pendingChanges().filter(hasChanges)
  if (sources.length === 0) {
    deleteNotificationsOfKind('songs-pending')
    return
  }
  if (fewer) {
    const current = listNotifications().find((n) => n.kind === 'songs-pending')
    if (current) {
      upsertNotification({
        id: current.id,
        kind: current.kind,
        data: { sources },
      })
    }
    return
  }
  const id = `songs-pending:${Bun.hash(JSON.stringify(sources)).toString(36)}`
  upsertNotification({ id, kind: 'songs-pending', data: { sources } })
  deleteNotificationsOfKind('songs-pending', id)
}
