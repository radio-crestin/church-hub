import { buildPushChanges } from './buildPushChanges'
import {
  type CloudIdentity,
  getCloudIdentity,
  saveReadCursor,
} from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import { fetchRemoteChanges } from './fetchRemoteChanges'
import { keysToMerge } from './keysToMerge'
import { takeChangeNotice } from './noticedChanges'
import { publishPcRoom } from './publishPcRoom'
import { pushChanges } from './pushChanges'
import { refreshReadUrl } from './refreshReadUrl'
import { rollBackRejected } from './rollBackRejected'
import { getServerConflict } from './serverConflict'
import { typesHeldBack } from './serviceEntityTypes'
import {
  forgetSyncVersions,
  getSyncVersions,
  setSyncVersions,
} from './syncVersionsStore'
import { withdrawnRows } from './withdrawnRows'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import { yieldToRequests } from '../../../utils/requestPriority'
import { broadcastSyncApplied } from '../../../websocket'
import { adoptRemoteIdentities } from '../adoptRemoteIdentities'
import { type ApplyResult, applyRemoteChanges } from '../applyRemoteChanges'
import { TOMBSTONE_RETENTION_DAYS } from '../constants'
import { getChangeAuthors } from '../getChangeAuthors'
import { getLatestPendingSeq } from '../getLatestPendingSeq'
import { getPendingKeys } from '../getPendingKeys'
import {
  editedSinceDeletedHere,
  getEditBases,
  settleEditBases,
} from '../join-edits'
import { dirtyKey, mergeLibraries } from '../mergeLibraries'
import { recordSyncFailure } from '../recordSyncFailure'
import { recordSyncSuccess } from '../recordSyncSuccess'
import { serializeLibrary } from '../serializeLibrary'
import { upsertSyncConfig } from '../syncConfigStore'
import { getSyncState } from '../syncStateStore'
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

type ApplyWhere = (apply: () => Promise<ApplyResult>) => Promise<ApplyResult>
let applyFirstRead: ApplyWhere = (apply) => apply()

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
 * Where a first read of the church (its whole library) is written: a
 * browser's server writes it in memory and saves it in one write
 * (writeInMemory); the PC writes in place.
 */
export function setFirstReadApply(where: ApplyWhere): void {
  applyFirstRead = where
}

interface RoundResult {
  outcome: 'done' | 'conflict' | 'unchanged'
  applied: number
  pushed: boolean
  reported: number
}

/**
 * One pull → merge → apply → push round against the church's bucket;
 * `notice`: a write another device announced, read directly when it can be.
 */
async function syncRound(
  identity: CloudIdentity,
  notice: ChangeNotice | null,
  signal: AbortSignal,
): Promise<RoundResult> {
  const cycleStartSeconds = Math.floor(Date.now() / 1000)

  const remote = await fetchRemoteChanges(identity, { notice })
  // A first read (the church's whole library, from its snapshot or every
  // segment) is the device's own state of the church from now on; so is all
  // its user may read once their rights changed.
  const firstRead = identity.seq === 0 || remote?.viewChanged === true
  // A church's whole library takes seconds to parse and apply on a phone:
  // the work waiting meanwhile (the page's requests, the live sync's
  // slides) runs before the local rows are read and merged with it. Never
  // after: an edit made between that read and the apply would be lost.
  if (remote && (firstRead || remote.fromSnapshot)) await yieldToRequests()
  const joining = remote?.fromSnapshot === true && identity.seq === 0
  // A server joining a church that already has a library matches its own
  // rows to the church's first, so nothing is duplicated.
  if (joining && remote) {
    adoptRemoteIdentities(remote.library)
  }
  const sentUpTo = getLatestPendingSeq()
  const dirtyKeys = getPendingKeys()
  const hasTombstonesToPush = getRawDatabase()
    .query<{ n: number }, []>(
      `SELECT COUNT(*) AS n FROM sync_tombstones t
        WHERE NOT EXISTS (SELECT 1 FROM sync_versions v
          WHERE v.entity_type = t.entity_type
            AND v.entity_uuid = t.entity_uuid AND v.deleted = 1)`,
    )
    .get()?.n
  if (!remote && dirtyKeys.size === 0 && !hasTombstonesToPush) {
    return { outcome: 'unchanged', applied: 0, pushed: false, reported: 0 }
  }

  const state = getSyncState()
  // A snapshot read by a server far behind is the whole church: every row
  // is merged, so only what changed is news. Read for the first time, a
  // row not edited here is taken as the church has it (keysToMerge).
  const keys =
    remote?.fromSnapshot && !firstRead
      ? undefined
      : keysToMerge(dirtyKeys, remote?.library ?? null, { firstRead })
  const local = await serializeLibrary(
    state.deviceId,
    state.deviceName,
    dirtyKeys,
    keys,
  )
  const { merged, applyOps } = mergeLibraries(
    local,
    remote?.library ?? null,
    dirtyKeys,
    cycleStartSeconds,
    {
      bases: getEditBases(),
      editedRemotely: editedSinceDeletedHere(remote?.versions),
    },
  )
  // A first read of the church: the rows new here are no news (no "added
  // on another device" for every song); an update or a conflict with this
  // server's own rows still is. What was read, its versions and where the
  // reads got to commit with the rows they describe: a server stopped
  // midway reads them again.
  const withdrawn = remote?.viewChanged
    ? withdrawnRows(remote.versions, dirtyKeys)
    : []
  const readOps = firstRead
    ? applyOps.map((op) =>
        op.changeKind === 'added' ? { ...op, silent: true } : op,
      )
    : applyOps
  const apply = () =>
    applyRemoteChanges([...readOps, ...withdrawn], () => {
      if (!remote) return
      setSyncVersions(remote.versions)
      forgetSyncVersions(
        withdrawn.map((op) => dirtyKey(op.entityType, op.uuid)),
      )
      saveReadCursor({
        seq: remote.seq,
        headEtag: remote.headEtag,
        readView: remote.view,
      })
    })
  const { appliedCount, reportedCount } =
    firstRead && applyOps.length > 0
      ? await applyFirstRead(apply)
      : await apply()
  if (remote) {
    identity.seq = remote.seq
    identity.headEtag = remote.headEtag
    identity.readView = remote.view
  }

  // Only edits and deletions made here go up: none (a device that only
  // reads, a first read), nothing to build, and no versions to read. Types
  // the service doesn't take yet stay queued for one that does.
  const heldBack = typesHeldBack(identity.serviceUrl)
  const changes = (
    dirtyKeys.size > 0 || local.tombstones.length > 0
      ? buildPushChanges(
          merged,
          local,
          dirtyKeys,
          applyOps,
          getSyncVersions(keys),
          getChangeAuthors(),
        )
      : []
  ).filter((change) => !heldBack.includes(change.type))
  if (changes.length > 0) {
    const pushed = await pushChanges(identity, changes, signal)
    if (pushed.outcome !== 'pushed') {
      // Refused changes go back as the church has them; the next round
      // sends the rest.
      const rolledBack =
        pushed.outcome === 'rejected'
          ? await rollBackRejected(identity, pushed.rejected, local)
          : 0
      return {
        outcome: 'conflict',
        applied: appliedCount,
        pushed: false,
        reported: reportedCount + rolledBack,
      }
    }
    logger.info(`Published ${changes.length} change(s) to cloud sync`)
  }

  // Only what this round read and sent: an edit queued after, even in the
  // same second, stays queued for the next round instead of being lost. A
  // change left queued once sent goes out again, and would undo a newer
  // one made elsewhere in the same second (a phone revoking a permission).
  const db = getRawDatabase()
  db.query(
    `DELETE FROM sync_pending WHERE seq <= ?
       AND entity_type NOT IN (SELECT value FROM json_each(?))`,
  ).run(sentUpTo, JSON.stringify(heldBack))
  settleEditBases(changes)
  db.query('DELETE FROM sync_tombstones WHERE deleted_at < ?').run(
    cycleStartSeconds - TOMBSTONE_RETENTION_DAYS * 24 * 3600,
  )
  return {
    outcome: 'done',
    applied: appliedCount,
    pushed: changes.length > 0,
    reported: reportedCount,
  }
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
      const result = await syncRound(
        identity,
        round === 0 ? notice : null,
        signal,
      )
      applied += result.applied
      reported += result.reported
      if (result.outcome === 'conflict') continue

      await recordSyncSuccess()
      // The pages read again what changed: a join's silent rows too, and
      // the rows a refused change put back.
      if (applied > 0 || reported > 0) {
        broadcastSyncApplied(Math.max(applied, reported))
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
    return { success: false, error: await recordSyncFailure(error) }
  }
}
