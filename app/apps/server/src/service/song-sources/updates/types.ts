import type { DiscoveryCandidateInput, DiscoveryMatchResult } from '../../songs'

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

/** The song updates: the last run's results and whether one is running. */
export interface SongUpdatesState {
  running: boolean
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

/** What a run's checks call as they go. */
export interface SongUpdatesHooks {
  /**
   * Between two batches of songs: tells the server what changed, then rests
   * when the run is in the background. Throws a RunInterrupted when it must
   * stop for now.
   */
  rest: () => Promise<void>
  /**
   * Which of these songs, that the library has not, it has a version of (see
   * matchVersions): asked of the server when they are few, whose index of
   * the library is always there, else compared here with a copy of it.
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
