import type {
  SongSyncProgress,
  SongUpdatesNews,
  SongUpdatesOutcome,
  SongUpdatesRun,
  SongUpdatesTask,
} from './types'
import { createLogger } from '../../../utils/logger'
import { broadcastNotificationsChanged } from '../../../websocket'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { serviceInProgress } from '../../heavy-work/serviceInProgress'
import { announceWrittenSongs } from '../../presented-song/announceWrittenSongs'
import { type DiscoveryCandidateInput, matchVersionsInTurns } from '../../songs'

const logger = createLogger('song-updates')

type RunOptions = Partial<SongUpdatesRun>

interface Run {
  type: SongUpdatesTask['type']
  done: Promise<SongUpdatesOutcome>
  /** Stops the job; what it saved so far stays. */
  stop: AbortController
  /** Nobody waits for it: it rests, and gives way to a service. */
  background: boolean
  progress: SongSyncProgress | null
}

let current: Run | null = null
/** What was asked for while a run ran: it runs right after. */
let queued: RunOptions | null = null
/** What the last run did, when it stopped before its end. */
let stopped: SongUpdatesTask['type'] | null = null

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

/** What GET /api/song-sources/updates tells of the run. */
export const songUpdatesRunState = () => ({
  running: current !== null,
  syncing: current !== null && current.type !== 'check',
  progress: current?.progress ?? null,
  stopped,
})

type Task = SongUpdatesTask extends infer T
  ? T extends SongUpdatesTask
    ? Omit<T, 'notificationId'>
    : never
  : never

/**
 * Runs the song sync's heavy job (songUpdatesJob), one at a time. It never
 * rejects: a run that hung or crashed again and again ended as 'failed', and
 * its page says so until the next one.
 */
function start(task: Task, background = false): Run {
  const run: Run = {
    type: task.type,
    done: Promise.resolve('done'),
    stop: new AbortController(),
    background,
    progress: null,
  }
  current = run
  stopped = null
  const hear = (news: SongUpdatesNews) => {
    if (news.type === 'progress') {
      run.progress = { done: news.done, total: news.total }
      return
    }
    announceWrittenSongs(news.songIds)
    broadcastNotificationsChanged()
  }
  run.done = runHeavyJob<SongUpdatesOutcome>(
    'song-updates',
    { ...task, notificationId: `songs-synced:${Date.now()}` },
    {
      signal: run.stop.signal,
      onTell: (news) => hear(news as SongUpdatesNews),
      onAsk: (songs) =>
        matchVersionsInTurns(songs as DiscoveryCandidateInput[]),
      onRest: () => ({
        background: run.background,
        serviceInProgress: run.background && serviceInProgress(),
      }),
    },
  )
    .catch((error): SongUpdatesOutcome => {
      if (run.stop.signal.aborted) return 'done'
      logger.error(`The song sync stopped before its end: ${error}`)
      stopped = task.type
      return 'failed'
    })
    .finally(() => {
      current = null
      broadcastNotificationsChanged()
      const next = queued
      queued = null
      if (next) void checkSongSources(next)
    })
  return run
}

/**
 * Checks the song sources in a process of its own, one run at a time: what
 * is asked for while one runs (a link just added, say) runs right after it,
 * all such requests as one. Tells how it ended.
 */
export function checkSongSources(
  options: RunOptions = {},
): Promise<SongUpdatesOutcome> {
  if (current) {
    queued = queued ? mergeRuns(queued, options) : options
    // Someone waits for it now: the run in their way no longer rests.
    if (!options.background) current.background = false
    return current.done
  }
  const { force = false, sourceIds, background = false } = options
  return start({ type: 'check', force, sourceIds, background }, background).done
}

/** Syncs every song waiting for the user's approval; without `withChanged`, only the new ones. */
export const syncPendingSongs = (
  withChanged: boolean,
): Promise<SongUpdatesOutcome> =>
  start({ type: 'sync-waiting', withChanged }).done

/** Updates or keeps some library songs a source changed. */
export const resolveChangedSongs = (
  sourceId: string,
  songIds: number[],
  action: 'update' | 'keep',
): Promise<SongUpdatesOutcome> =>
  start({ type: 'resolve-changed', sourceId, songIds, action }).done

/** Stops the running check, and the one asked for after it; false when none runs. */
export function cancelSongUpdates(): boolean {
  if (!current) return false
  logger.info('Song updates cancelled by the user')
  queued = null
  current.stop.abort()
  return true
}
