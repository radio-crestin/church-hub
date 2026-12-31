import { getCloudIdentity } from './cloudIdentityStore'
import { takeChangeNotice } from './noticedChanges'
import { publishPcRoom } from './publishPcRoom'
import { refreshReadUrl } from './refreshReadUrl'
import { runRound } from './round/runRound'
import { getServerConflict } from './serverConflict'
import { createLogger } from '../../../utils/logger'
import { broadcastSyncApplied } from '../../../websocket'
import { refreshPresentedSong } from '../../presented-song/refreshPresentedSong'
import { tellPagesSongsChanged } from '../../presented-song/tellPagesSongsChanged'
import { countPendingChanges } from '../countPendingChanges'
import { waitsForService } from '../readAgain'
import { recordSyncFailure } from '../recordSyncFailure'
import { recordSyncSuccess } from '../recordSyncSuccess'
import { upsertSyncConfig } from '../syncConfigStore'
import type { SyncCycleResult } from '../types'

const logger = createLogger('sync')

/** A write refused as a conflict is pulled, merged and sent again this often. */
const MAX_CONFLICT_ROUNDS = 3
/** The PC checks in with the service at least this often (reads skip it). */
const CHECK_IN_EVERY_MS = 15 * 60 * 1000

let running: Promise<SyncCycleResult> | null = null
/** Aborts the cycle under way (withCloudSyncStopped). */
let stopRunning: AbortController | null = null
/** Callers replacing what the cycles work on; no cycle starts meanwhile. */
let stops = 0
let lastCheckInAt = 0
let skipCheckIn = false
let followUp: (() => Promise<void>) | null = null

/**
 * The read path and the device were confirmed with the service a moment
 * ago (a browser that just joined): the next cycle reads at once, and
 * the one after checks in.
 */
export function skipNextCheckIn(): void {
  skipCheckIn = true
}

/**
 * Work that follows each successful cycle on this device, outside the
 * cycle's turn (the PC publishing the media its data shows: cloud-media).
 */
export function setCloudSyncFollowUp(work: () => Promise<void>): void {
  followUp = work
}

/**
 * The cloud transport's sync cycle (T-171): reads what changed from the
 * church's bucket, merges it with the local library (last writer wins, the
 * Drive transport's merge), applies it, and publishes the local edits that
 * won through the sync service. A write the service refuses as a conflict is
 * pulled and merged again; one it refuses as not allowed is put back as the
 * church has it. Failures are kept on sync_config.lastError.
 *
 * One cycle at a time: a call while one runs waits for it and returns its
 * result, unless it `waitsItsTurn` (a sync asked for now, a change that must
 * go out now like a user's sign-out): then it waits for that cycle and runs
 * its own, so what was queued before the call is sent, and what the church
 * had is applied, when it returns.
 */
export async function runCloudSyncCycle({
  waitsItsTurn = false,
} = {}): Promise<SyncCycleResult> {
  if (running && !waitsItsTurn) return running
  while (running) await running
  if (stops > 0) return { success: false, skipped: 'stopped' }
  const stop = new AbortController()
  stopRunning = stop
  running = cloudSyncCycle(stop.signal)
    .then((result) => {
      if (result.success) void followUp?.()
      return result
    })
    .finally(() => {
      running = null
      stopRunning = null
    })
  return running
}

/**
 * Runs `work`, which replaces what the cycles work on (the database, by a
 * restore; the church, by a disconnect), with no cycle under way: the one
 * running stops at its next request, and none starts until `work` is done.
 * A cycle that outlived them would write the church it was sending into
 * what replaced it: in a restored database, the seq its sends got to, past
 * the segments sent since that backup, which the database then never reads;
 * it sends their rows on v0 and is refused on every cycle after.
 */
export async function withCloudSyncStopped<T>(
  work: () => Promise<T>,
): Promise<T> {
  stops++
  try {
    stopRunning?.abort()
    await cloudSyncSettled()
    return await work()
  } finally {
    stops--
  }
}

/** Resolves once no sync cycle runs (one running finishes, its upload included). */
export async function cloudSyncSettled(): Promise<void> {
  while (running) await running.catch(() => {})
}

async function cloudSyncCycle(signal: AbortSignal): Promise<SyncCycleResult> {
  // Whatever the outcome, this cycle answers the writes announced so far.
  const notice = takeChangeNotice()
  const identity = await getCloudIdentity()
  if (!identity) {
    await upsertSyncConfig({ lastError: 'not_connected' })
    return { success: false, skipped: 'not_connected', error: 'not_connected' }
  }

  if (getServerConflict()) {
    await upsertSyncConfig({ lastError: 'server_in_use' })
    return { success: false, error: 'server_in_use' }
  }

  let wroteSongs = false
  try {
    // Reads go to the bucket alone; checking in finds another PC holding
    // this church's token, a new read path and a new owner.
    if (skipCheckIn) skipCheckIn = false
    else if (Date.now() - lastCheckInAt > CHECK_IN_EVERY_MS) {
      await refreshReadUrl(identity)
      lastCheckInAt = Date.now()
    }
    // Where this PC answers, for its devices (sent only when it changed).
    await publishPcRoom(identity)
    let applied = 0
    let reported = 0
    for (let round = 0; round < MAX_CONFLICT_ROUNDS; round++) {
      const result = await runRound(
        identity,
        round === 0 ? notice : null,
        signal,
        (songIds) => {
          wroteSongs = true
          refreshPresentedSong(songIds)
        },
      )
      applied += result.applied
      reported += result.reported
      if (result.outcome === 'conflict') continue

      await recordSyncSuccess()
      // The pages read again what changed: a join's silent rows too, and
      // the rows a refused change put back.
      if (applied > 0 || reported > 0) {
        // Its chords or its songbook may have changed, not only its words.
        refreshPresentedSong()
        broadcastSyncApplied(Math.max(applied, reported))
      }
      if (waitsForService() && countPendingChanges().total > 0) {
        return { success: true, skipped: 'after_service', applied }
      }
      if (result.outcome === 'unchanged' && applied === 0) {
        return { success: true, skipped: 'no_changes' }
      }
      return { success: true, applied, pushed: result.pushed }
    }
    throw new Error('conflict: rows keep changing elsewhere, retrying later')
  } catch (error) {
    if (signal.aborted) {
      logger.info('Sync cycle stopped: its database or church is replaced')
      return { success: false, skipped: 'stopped' }
    }
    // What it read is written; only its own changes were not sent.
    if (wroteSongs) tellPagesSongsChanged()
    return { success: false, error: await recordSyncFailure(error) }
  }
}
