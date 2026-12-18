import { isOnline } from './isOnline'
import { getAutoUpdateSongs } from './sourceUpdatesStore'
import { isCompiledSidecar } from '../../../utils/isCompiledSidecar'
import { createLogger } from '../../../utils/logger'
import {
  builtLibraryVersionIndex,
  clearSearchCache,
  refreshLibrarySong,
} from '../../songs'

const logger = createLogger('song-updates')

/** A bit after start, so opening the app comes first. */
const START_DELAY_MS = 30_000
const DAILY_MS = 24 * 60 * 60 * 1000
/** How long a worker in a long SQLite step may take to let go of the database. */
const RELEASE_TIMEOUT_MS = 30_000

interface Run {
  done: Promise<void>
  /** Stops the worker; what it saved so far stays. */
  stop: () => void
  /** Stops it once it has closed its database connection. */
  release: () => Promise<void>
  options: RunOptions
}

interface RunOptions {
  force?: boolean
  /** Only these sources; every source when left out. */
  sourceIds?: string[]
}

let current: Run | null = null
/** What was asked for while a run ran or a restore paused them: it runs right after. */
let queued: RunOptions | null = null
/** Restores under way: no check runs while one swaps the database. */
let pauses = 0

/** Two requests as one: forced if either is, every source if either asks. */
function mergeRuns(a: RunOptions, b: RunOptions): RunOptions {
  return {
    force: a.force || b.force,
    sourceIds:
      a.sourceIds && b.sourceIds
        ? [...new Set([...a.sourceIds, ...b.sourceIds])]
        : undefined,
  }
}

/**
 * The worker's file. In the compiled sidecar every worker is an entrypoint
 * of its own (scripts/workerEntrypoints.ts), found by its path from src/;
 * from source, it is the file next to this one.
 */
function workerSpecifier(): string | URL {
  return isCompiledSidecar()
    ? './service/song-sources/updates/songUpdatesWorker.ts'
    : new URL('./songUpdatesWorker.ts', import.meta.url)
}

export function isSongUpdatesRunning(): boolean {
  return current !== null
}

/**
 * Runs the song updates in a worker thread (see songUpdatesWorker.ts), one
 * run at a time: what is asked for while one runs (a link just added, say)
 * runs right after it, all such requests as one.
 */
export function runSongUpdatesInWorker(
  options: RunOptions = {},
): Promise<void> {
  if (current || pauses > 0) {
    queued = queued ? mergeRuns(queued, options) : options
    return current?.done ?? Promise.resolve()
  }
  const worker = new Worker(workerSpecifier())
  let releasing = false
  let stop = () => {}
  const done = new Promise<void>((resolve) => {
    stop = () => {
      worker.terminate()
      // Songs added from the worker: searches must see them.
      clearSearchCache()
      current = null
      resolve()
      runQueued()
    }
    worker.onmessage = (event: MessageEvent) => {
      if (releasing) return
      const message = event.data
      if (message?.type === 'library-index-wanted') {
        // A copy of the server's (or none yet: the worker builds its own).
        worker.postMessage({
          type: 'library-index',
          index: builtLibraryVersionIndex(),
        })
        return
      }
      if (message?.type === 'library-changed') {
        // The songs the worker added or updated, now in the server's index.
        for (const songId of message.songIds as number[]) {
          refreshLibrarySong(songId)
        }
        return
      }
      if (message?.type === 'failed') {
        logger.error(`Song updates failed: ${message.error}`)
      }
      stop()
    }
    worker.onerror = (event) => {
      logger.error(`Song updates worker: ${event.message}`)
      stop()
    }
  })
  const release = async () => {
    releasing = true
    // A worker that fails meanwhile is stopped by onerror: done.
    await Promise.race([closedDatabase(worker), done])
    stop()
  }
  current = { done, stop, release, options }
  worker.postMessage({
    type: 'run',
    force: options.force ?? false,
    autoUpdate: getAutoUpdateSongs(),
    sourceIds: options.sourceIds,
  })
  return done
}

function runQueued(): void {
  const next = queued
  queued = null
  if (next) void runSongUpdatesInWorker(next)
}

/** Asks the worker to close its database connection, and waits for it to say so. */
function closedDatabase(worker: Worker): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      logger.warning('Song updates worker did not close its database in time')
      resolve()
    }, RELEASE_TIMEOUT_MS)
    worker.addEventListener('message', (event: MessageEvent) => {
      if (event.data?.type !== 'closed') return
      clearTimeout(timer)
      resolve()
    })
    worker.postMessage({ type: 'close' })
  })
}

/**
 * Stops the song updates while `replace` swaps the database file (a
 * restore): the worker's own connection would otherwise keep the old file
 * and its WAL open, so the new one fails to open (disk I/O error, a locked
 * file on Windows) or the worker writes into it half-swapped. The check
 * stopped, and any asked for meanwhile, runs again once it is done.
 */
export async function withSongUpdatesPaused<T>(
  replace: () => Promise<T>,
): Promise<T> {
  pauses++
  const stopped = current
  try {
    if (stopped) {
      logger.info('Song updates stopped for a database restore')
      queued = queued ? mergeRuns(queued, stopped.options) : stopped.options
      await stopped.release()
    }
    return await replace()
  } finally {
    pauses--
    if (pauses === 0) runQueued()
  }
}

/** Stops the running check, and the one asked for after it; false when none runs. */
export function cancelSongUpdates(): boolean {
  if (!current) return false
  logger.info('Song updates cancelled by the user')
  queued = null
  current.stop()
  return true
}

/** A scheduled check starts only online; offline it quietly waits for the next. */
async function runScheduled(): Promise<void> {
  if (!(await isOnline())) {
    logger.info('No internet connection: the song sources are checked later')
    return
  }
  await runSongUpdatesInWorker()
}

/**
 * Checks the song sources a bit after start, then daily. Off when
 * CHURCH_HUB_SONG_UPDATES_AT_START is "false" (the e2e server: tests start
 * the runs they need).
 */
export function startSongUpdates(): void {
  if (process.env.CHURCH_HUB_SONG_UPDATES_AT_START === 'false') return
  setTimeout(() => void runScheduled(), START_DELAY_MS)
  setInterval(() => void runScheduled(), DAILY_MS)
}
