import { fetcher } from '~/utils/fetcher'
import { songSourceErrorText } from './songSourcesApi'

/** What the server's last check of one song source found. */
export interface SourceUpdate {
  sourceId: string
  name: string
  checksum: string
  /** How many songs it has; unknown until a check reads them. */
  songCount?: number
  /** New songs the library lacks, waiting for approval. */
  newCount: number
  /** Songs the library has under another title: for review here. */
  similarCount: number
  /** Library songs the source changed, waiting for approval. */
  changedCount: number
  /** Songs the sync added when the source last changed. */
  imported: number
  /** Library songs it brought up to date then. */
  updated: number
  checkedAt: number
  /** Why the source could not be checked, when it could not. */
  error?: string
  /** The HTTP status its download got, when that was why, e.g. "403 Forbidden". */
  httpStatus?: string
}

/** A song in a notification; `id` once it is in the library. */
export interface SongRef {
  id?: number
  title: string
}

/** Some songs: how many, and the first of them. */
export interface SongSet {
  count: number
  songs: SongRef[]
}

/** One source's songs added and updated (or to add and update). */
export interface SourceSongChanges {
  sourceId: string
  name: string
  added: SongSet
  updated: SongSet
}

/** A songs-synced or songs-pending notification's details. */
export interface SongSyncData {
  sources: SourceSongChanges[]
}

/** GET /api/song-sources/updates */
export interface SongUpdatesState {
  running: boolean
  /** What runs saves what the user chose, rather than checks the sources. */
  syncing: boolean
  /** How many of the songs waiting for approval are synced, while they are. */
  progress: { done: number; total: number } | null
  /** What the last run did when it stopped before its end: it can be tried again. */
  stopped: 'check' | 'sync-waiting' | 'resolve-changed' | null
  autoUpdate: boolean
  /** The sources turned off: not checked, nothing synced from them. */
  offSourceIds: string[]
  finishedAt: number | null
  sources: SourceUpdate[]
}

interface ApiResponse<T> {
  data?: T
  error?: string
}

async function call(url: string, method = 'GET', body?: unknown) {
  const response = await fetcher<ApiResponse<SongUpdatesState>>(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.error) throw new Error(songSourceErrorText(response.error))
  return response.data as SongUpdatesState
}

/** Each source's last check for new songs, done by the server. */
export const getSongUpdates = () => call('/api/song-sources/updates')

/** Checks the sources again now (in a process of its own on the server). */
export const runSongUpdates = (options: {
  force?: boolean
  sourceIds?: string[]
}) => call('/api/song-sources/updates/run', 'POST', options)

export const setAutoUpdateSongs = (autoUpdate: boolean) =>
  call('/api/song-sources/updates/settings', 'PUT', { autoUpdate })

/** Turns a source on (it syncs right away, in the background) or off. */
export const setSourceSync = (sourceId: string, enabled: boolean) =>
  call(`/api/song-sources/${encodeURIComponent(sourceId)}/sync`, 'PUT', {
    enabled,
  })

/** Stops the running check; what it synced so far stays. */
export const cancelSongUpdates = () =>
  call('/api/song-sources/updates/cancel', 'POST')

/**
 * Syncs the songs waiting for approval: new songs and updates. Answered
 * within seconds: a long one goes on (`syncing`), as does the next.
 */
export const syncPendingSongs = () =>
  call('/api/song-sources/updates/sync', 'POST')

/**
 * Gives some library songs a source changed its newer lyrics (`update`), or
 * keeps the library's and stops offering that version (`keep`).
 */
export const resolveChangedSongs = (
  sourceId: string,
  songIds: number[],
  action: 'update' | 'keep',
) =>
  call(`/api/song-sources/${encodeURIComponent(sourceId)}/changed`, 'POST', {
    songIds,
    action,
  })

/** Counts a source's waiting songs again, after an import here. */
export const recountSourceSongs = (sourceId: string) =>
  call(`/api/song-sources/${encodeURIComponent(sourceId)}/recount`, 'POST')
