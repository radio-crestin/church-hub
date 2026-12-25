/**
 * The song updates' worker thread: downloading, reading and comparing
 * thousands of songs is CPU and SQLite work that would otherwise hold up the
 * server's main thread, and so every request the app makes meanwhile.
 * A separate entrypoint of the compiled sidecar (scripts/compile.ts).
 *
 * It borrows the server's library version index rather than building its
 * own, or has it compare a few songs, and tells the server the songs it saved, so the server's stays up to
 * date (see songUpdatesRunner.ts for the server's side).
 */
// First: its imports reach werift (see reflectMetadata.ts).
import '../../../reflectMetadata'

import { RunInterrupted } from './RunInterrupted'
import { runSongUpdates } from './runSongUpdates'
import type { SongUpdatesHooks, SongUpdatesRun } from './types'
import { closeDatabase, connectDatabase } from '../../../db'
import {
  borrowLibraryVersionIndexFrom,
  builtLibraryVersionIndex,
  type DiscoveryMatchResult,
  type LibraryVersionIndex,
  matchVersions,
  prepareLibraryVersionIndex,
  takeChangedLibrarySongs,
  trackLibrarySongChanges,
} from '../../songs'

declare const self: Worker

/** Songs the server compares itself: a few ms each, where a copy of its index is hundreds of MB. */
const FEW_SONGS = 25

/** The server's answer to "may I go on?", between two batches. */
export interface GoOn {
  type: 'go-on'
  /** Nobody waits for the run: it leaves the computer to others. */
  background: boolean
  /** Something is on the projector, or a stream runs. */
  serviceInProgress: boolean
}

type ServerMessage =
  | GoOn
  | ({ type: 'run' } & SongUpdatesRun)
  | { type: 'library-index'; index: LibraryVersionIndex | null }
  /** The versions asked for; null while the server's index is not built. */
  | { type: 'versions'; results: DiscoveryMatchResult[] | null }
  /** A restore is about to replace the database file: let go of it now. */
  | { type: 'close' }

let connected = false
let goOn: ((answer: GoOn) => void) | null = null
let versions: ((results: DiscoveryMatchResult[] | null) => void) | null = null
let lent: ((index: LibraryVersionIndex | null) => void) | null = null

borrowLibraryVersionIndexFrom(
  () =>
    new Promise((resolve) => {
      lent = resolve
      self.postMessage({ type: 'library-index-wanted' })
    }),
)
trackLibrarySongChanges()

function tellLibraryChanges(): void {
  const songIds = takeChangedLibrarySongs()
  if (songIds.length > 0) self.postMessage({ type: 'library-changed', songIds })
}

/**
 * How long a run in the background rests, for the time it worked: it then
 * takes at most a quarter of one processor core.
 */
const REST_PER_WORK = 3
const MAX_REST_MS = 10_000
let workedSince = performance.now()

async function rest(): Promise<void> {
  tellLibraryChanges()
  const answer = await new Promise<GoOn>((resolve) => {
    goOn = resolve
    self.postMessage({ type: 'may-go-on' })
  })
  if (answer.background) {
    if (answer.serviceInProgress) throw new RunInterrupted()
    const worked = performance.now() - workedSince
    await Bun.sleep(Math.min(worked * REST_PER_WORK, MAX_REST_MS))
  }
  workedSince = performance.now()
}

const compareVersions: SongUpdatesHooks['matchVersions'] = async (songs) => {
  if (songs.length <= FEW_SONGS && !builtLibraryVersionIndex()) {
    const results = await new Promise<DiscoveryMatchResult[] | null>(
      (resolve) => {
        versions = resolve
        self.postMessage({ type: 'versions-wanted', songs })
      },
    )
    if (results) return results
  }
  await prepareLibraryVersionIndex()
  return matchVersions(songs)
}

self.onmessage = async (event: MessageEvent<ServerMessage>) => {
  const message = event.data
  if (message.type === 'close') {
    closeDatabase()
    self.postMessage({ type: 'closed' })
    return
  }
  if (message.type === 'go-on') {
    goOn?.(message)
    goOn = null
    return
  }
  if (message.type === 'versions') {
    versions?.(message.results)
    versions = null
    return
  }
  if (message.type === 'library-index') {
    lent?.(message.index)
    lent = null
    return
  }
  if (!connected) {
    connectDatabase()
    connected = true
  }
  try {
    workedSince = performance.now()
    const outcome = await runSongUpdates(message, {
      rest,
      matchVersions: compareVersions,
    })
    tellLibraryChanges()
    self.postMessage({ type: 'done', outcome })
  } catch (error) {
    tellLibraryChanges()
    self.postMessage({ type: 'failed', error: String(error) })
  }
}
