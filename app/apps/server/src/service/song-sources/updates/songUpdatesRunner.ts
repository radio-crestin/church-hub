import { setImmediate as nextTurn } from 'node:timers/promises'

import { forgetCheckedSources } from './forgetCheckedSources'
import { serviceInProgress } from './serviceInProgress'
import type { GoOn } from './songUpdatesWorker'
import type { SongUpdatesOutcome, SongUpdatesRun } from './types'
import { isCompiledSidecar } from '../../../utils/isCompiledSidecar'
import { createLogger } from '../../../utils/logger'
import {
  builtLibraryVersionIndex,
  clearSearchCache,
  matchVersions,
  refreshLibrarySong,
} from '../../songs'

const logger = createLogger('song-updates')

/** How long a worker in a long SQLite step may take to let go of the database. */
const RELEASE_TIMEOUT_MS = 30_000

interface Run {
  done: Promise<SongUpdatesOutcome>
  /** Stops the worker; what it saved so far stays. */
  stop: () => void
  /** Stops it once it has closed its database connection. */
  release: () => Promise<void>
  options: RunOptions
}

type RunOptions = Partial<SongUpdatesRun>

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
    background: a.background && b.background,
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
 * runs right after it, all such requests as one. Tells how it ended.
 */
export function runSongUpdatesInWorker(
  options: RunOptions = {},
): Promise<SongUpdatesOutcome> {
  if (current || pauses > 0) {
    queued = queued ? mergeRuns(queued, options) : options
    // Someone waits for it now: the run in their way no longer rests.
    if (current && !options.background) current.options.background = false
    return current?.done ?? Promise.resolve('done')
  }
  const worker = new Worker(workerSpecifier())
  let releasing = false
  let stop = (_outcome?: SongUpdatesOutcome) => {}
  const run = { ...options }
  const done = new Promise<SongUpdatesOutcome>((resolve) => {
    stop = (outcome = 'done') => {
      worker.terminate()
      // Songs added from the worker: searches must see them.
      clearSearchCache()
      current = null
      resolve(outcome)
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
        void refreshLibrarySongs(message.songIds as number[])
        return
      }
      if (message?.type === 'versions-wanted') {
        worker.postMessage({
          type: 'versions',
          results: builtLibraryVersionIndex()
            ? matchVersions(message.songs)
            : null,
        })
        return
      }
      if (message?.type === 'may-go-on') {
        const background = run.background ?? false
        worker.postMessage({
          type: 'go-on',
          background,
          serviceInProgress: background && serviceInProgress(),
        } satisfies GoOn)
        return
      }
      if (message?.type === 'failed') {
        logger.error(`Song updates failed: ${message.error}`)
      }
      stop(message?.type === 'done' ? message.outcome : 'failed')
    }
    worker.onerror = (event) => {
      logger.error(`Song updates worker: ${event.message}`)
      stop('failed')
    }
  })
  const release = async () => {
    releasing = true
    // A worker that fails meanwhile is stopped by onerror: done.
    await Promise.race([closedDatabase(worker), done])
    stop()
  }
  current = { done, stop, release, options: run }
  worker.postMessage({
    type: 'run',
    force: options.force ?? false,
    sourceIds: options.sourceIds,
    background: options.background ?? false,
  } satisfies SongUpdatesRun & { type: 'run' })
  return done
}

function runQueued(): void {
  const next = queued
  queued = null
  if (next) void runSongUpdatesInWorker(next)
}

/** Songs taken into the server's index at a time, so its requests never wait long. */
const SONGS_PER_TURN = 20

async function refreshLibrarySongs(songIds: number[]): Promise<void> {
  for (let i = 0; i < songIds.length; i += SONGS_PER_TURN) {
    for (const songId of songIds.slice(i, i + SONGS_PER_TURN)) {
      refreshLibrarySong(songId)
    }
    await nextTurn()
  }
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
    const replaced = await replace()
    // What was checked and synced was the other database's.
    forgetCheckedSources()
    return replaced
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
