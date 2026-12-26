import type { DiscoveryCandidateInput, DiscoveryMatchResult } from '../../songs'
import type { SongSource } from '../types'

/** What the last check of one song source found. */
export interface SourceUpdate {
  sourceId: string
  name: string
  /** The source's checksum at the check ('' when it offers none). */
  checksum: string
  /** How many songs it has; unknown until a check reads them. */
  songCount?: number
  /** New songs the library lacks, waiting for the user's approval. */
  newCount: number
  /** Songs the library has under another title: for review in Song discovery. */
  similarCount: number
  /** Library songs the source changed, waiting for the user's approval. */
  changedCount: number
  /** Songs the sync added when the source last changed. */
  imported: number
  /** Library songs (not edited by hand) it brought up to date then. */
  updated: number
  checkedAt: number
  /** Why the source could not be checked, when it could not. */
  error?: string
  /** The HTTP status its download got, when that was why, e.g. "403 Forbidden". */
  httpStatus?: string
}

export interface SongSyncProgress {
  done: number
  total: number
}

/** The song updates: the last run's results and whether one is running. */
export interface SongUpdatesState {
  running: boolean
  /** What runs saves what the user chose, rather than checks the sources. */
  syncing: boolean
  /** How many of the songs waiting for approval are synced, while they are. */
  progress: SongSyncProgress | null
  /** What the last run did when it stopped before its end (it hung or crashed, again and again): it can be tried again. */
  stopped: SongUpdatesTask['type'] | null
  /** Sync without approval: add new songs and updates on their own. */
  autoUpdate: boolean
  /** The sources the church turned off (see offSources). */
  offSourceIds: string[]
  finishedAt: number | null
  sources: SourceUpdate[]
}

/** What a run is asked to do. */
export interface SongUpdatesRun {
  /** Check every source again, even when its checksum did not change. */
  force: boolean
  /** Only these sources; every source when left out. */
  sourceIds?: string[]
  /**
   * On its own, not asked for by anyone: it rests between batches, stops
   * while a service is live, and skips what was checked lately.
   */
  background: boolean
}

/** What the song sync's heavy job (songUpdatesJob) is asked to do. */
export type SongUpdatesTask = {
  /** The notification that tells what it synced: one, even when it is started again. */
  notificationId: string
} & (
  | ({ type: 'check' } & SongUpdatesRun)
  /**
   * The user's approval of the songs that wait for it: of the new ones only,
   * without `withChanged`.
   */
  | { type: 'sync-waiting'; withChanged: boolean }
  /** The user's choice for some library songs a source changed. */
  | {
      type: 'resolve-changed'
      sourceId: string
      songIds: number[]
      action: 'update' | 'keep'
    }
)

/** What the job tells the server as it goes. */
export type SongUpdatesNews =
  /** Songs saved: the server's searches and version index learn about them. */
  | { type: 'songs-saved'; songIds: number[] }
  | { type: 'progress'; done: number; total: number }

/** What a run's checks call as they go. */
export interface SongUpdatesHooks {
  /**
   * Between two batches of songs: rests when the run is in the background.
   * Throws a RunInterrupted when it must stop for now.
   */
  rest: () => Promise<void>
  /** Writes one piece to the library: all of it, or nothing. */
  write: <T>(piece: () => T) => Promise<T>
  /** Tells the user the songs a write saved, in the same write. */
  record: (
    source: SongSource,
    synced: { added: SongRef[]; updated: SongRef[] },
  ) => void
  /** So many of the waiting songs are done: synced, or found there already. */
  dealtWith: (songs: number) => void
  /** The next piece (a download, say) may take a while. */
  expectLong: () => void
  /**
   * Which of these songs, that the library has not, it has a version of (see
   * matchVersions): asked of the server when they are few, whose index of
   * the library is always there, else compared with an index built for it.
   */
  matchVersions: (
    songs: DiscoveryCandidateInput[],
  ) => Promise<DiscoveryMatchResult[]>
}

/** How a run ended: 'interrupted' by a service, or with a source that 'failed'. */
export type SongUpdatesOutcome = 'done' | 'interrupted' | 'failed'

/** A song in a notification; `id` once it is in the library. */
export interface SongRef {
  id?: number
  title: string
}

/** Some songs: how many, and the first of them by title. */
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
