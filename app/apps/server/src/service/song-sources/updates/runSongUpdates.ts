import {
  checkSourceForUpdates,
  type SourceCheck,
} from './checkSourceForUpdates'
import { RunInterrupted } from './RunInterrupted'
import {
  recordSyncedNotification,
  refreshPendingNotification,
  toChanges,
} from './songSyncNotifications'
import {
  getOffSourceIds,
  getStoredSourceUpdates,
  saveSourceUpdates,
} from './sourceUpdatesStore'
import type {
  SongUpdatesHooks,
  SongUpdatesOutcome,
  SongUpdatesRun,
  SourceSongChanges,
  SourceUpdate,
} from './types'
import { createLogger } from '../../../utils/logger'
import { DownloadError } from '../links/DownloadError'
import { listSongSources } from '../listSongSources'
import type { SongSource } from '../types'

const logger = createLogger('song-updates')

/** In the background, a source checked this lately is left for the next day. */
const CHECKED_LATELY_MS = 20 * 60 * 60 * 1000

/** A source that could not be reached keeps its last result. */
const lastResult = (
  source: SongSource,
  last: SourceUpdate | undefined,
): SourceUpdate => ({
  sourceId: source.id,
  name: source.name,
  checksum: last?.checksum ?? '',
  songCount: last?.songCount,
  newCount: last?.newCount ?? 0,
  similarCount: last?.similarCount ?? 0,
  changedCount: last?.changedCount ?? 0,
  imported: 0,
  updated: 0,
  checkedAt: last?.checkedAt ?? 0,
})

/** Why a check stopped, on its result. */
const withError = (update: SourceUpdate, error: unknown): SourceUpdate => ({
  ...update,
  error: error instanceof Error ? error.message : String(error),
  httpStatus: error instanceof DownloadError ? error.status : undefined,
})

/**
 * The sources a run checks: those asked for, or every one the church did not
 * turn off; in the background, not those checked lately.
 */
function sourcesToCheck(
  run: SongUpdatesRun,
  last: Map<string, SourceUpdate>,
): SongSource[] {
  const all = listSongSources()
  if (run.sourceIds) return all.filter((s) => run.sourceIds?.includes(s.id))
  const off = new Set(getOffSourceIds())
  const since = Date.now() - CHECKED_LATELY_MS
  return all.filter((source) => {
    if (off.has(source.id)) return false
    const update = last.get(source.id)
    return (
      !run.background || !!update?.error || !((update?.checkedAt ?? 0) > since)
    )
  })
}

async function checkSource(
  source: SongSource,
  last: SourceUpdate | undefined,
  run: SongUpdatesRun,
  hooks: SongUpdatesHooks,
): Promise<SourceCheck> {
  try {
    return await checkSourceForUpdates(source, last, run.force, hooks)
  } catch (stoppedBy) {
    return {
      update: lastResult(source, last),
      synced: { added: [], updated: [] },
      stoppedBy,
    }
  }
}

/**
 * Checks the song sources, one at a time. As soon as each is known, it saves
 * the result and records what it synced in the notifications (so a cancelled
 * run still tells); what waits for approval is recorded at the end. A source
 * that fails doesn't stop the others; a service that begins stops the run.
 */
export async function runSongUpdates(
  run: SongUpdatesRun,
  hooks: SongUpdatesHooks,
): Promise<SongUpdatesOutcome> {
  const started = performance.now()
  const known = new Set(listSongSources().map((source) => source.id))
  const updates = new Map(
    getStoredSourceUpdates()
      .filter((update) => known.has(update.sourceId))
      .map((update) => [update.sourceId, update]),
  )
  const sources = sourcesToCheck(run, updates)
  const changes: SourceSongChanges[] = []
  const notificationId = `songs-synced:${Date.now()}`
  let outcome: SongUpdatesOutcome = 'done'
  for (const source of sources) {
    const sourceStarted = performance.now()
    const last = updates.get(source.id)
    const check = await checkSource(source, last, run, hooks)
    const { synced, stoppedBy } = check
    const interrupted = stoppedBy instanceof RunInterrupted
    changes.push(toChanges(source, synced))
    updates.set(
      source.id,
      stoppedBy && !interrupted
        ? withError(check.update, stoppedBy)
        : check.update,
    )
    saveSourceUpdates([...updates.values()])
    recordSyncedNotification(notificationId, changes)
    logger.info(
      `${source.name}: ${(performance.now() - sourceStarted).toFixed(0)} ms, ${synced.added.length} added, ${synced.updated.length} updated${stoppedBy ? `, stopped: ${stoppedBy}` : ''}`,
    )
    if (interrupted) {
      outcome = 'interrupted'
      break
    }
    if (stoppedBy) outcome = 'failed'
  }
  // Once, at the end: each new set of waiting songs is a new notification,
  // which would pop up again after every source. Not of one stopped half-way:
  // what it left is synced when it goes on.
  if (outcome !== 'interrupted') refreshPendingNotification()
  logger.info(
    `Checked ${sources.length} sources in ${(performance.now() - started).toFixed(0)} ms: ${outcome}`,
  )
  return outcome
}
