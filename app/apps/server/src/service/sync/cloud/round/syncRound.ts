import { RoundTooLarge } from './RoundTooLarge'
import type { RoundLimits, RoundResult } from './types'
import { getRawDatabase } from '../../../../db'
import type { SyncEntityType } from '../../../../db/schema/sync'
import { saveInBackground } from '../../../../db/writeTurns'
import { createLogger } from '../../../../utils/logger'
import { yieldToRequests } from '../../../../utils/requestPriority'
import { adoptRemoteIdentities } from '../../adoptRemoteIdentities'
import { type ApplyResult, applyRemoteChanges } from '../../applyRemoteChanges'
import { TOMBSTONE_RETENTION_DAYS } from '../../constants'
import { countPendingChanges } from '../../countPendingChanges'
import { getChangeAuthors } from '../../getChangeAuthors'
import { getLatestPendingSeq } from '../../getLatestPendingSeq'
import { getPendingKeys } from '../../getPendingKeys'
import {
  editedSinceDeletedHere,
  getEditBases,
  isJoinable,
  settleEditBases,
} from '../../join-edits'
import { dirtyKey, mergeLibraries } from '../../mergeLibraries'
import { serializeLibrary } from '../../serializeLibrary'
import { getSyncState } from '../../syncStateStore'
import {
  rememberKnownNames,
  unreadNames,
} from '../../unknown-fields/knownNames'
import { listLeftOut, noteLeftOut } from '../../unknown-fields/leftOutStore'
import { takeUpKnownFields } from '../../unknown-fields/takeUpKnownFields'
import { buildPushChanges } from '../buildPushChanges'
import { type CloudIdentity, saveReadCursor } from '../cloudIdentityStore'
import type { ChangeNotice } from '../committedChanges'
import { fetchRemoteChanges } from '../fetchRemoteChanges'
import { keysToMerge } from '../keysToMerge'
import { pushChanges } from '../pushChanges'
import { rollBackRejected } from '../rollBackRejected'
import {
  forgetSyncVersions,
  getSyncVersions,
  setSyncVersions,
} from '../syncVersionsStore'
import { withdrawnRows } from '../withdrawnRows'

const logger = createLogger('sync')

type ApplyWhere = (apply: () => Promise<ApplyResult>) => Promise<ApplyResult>
let applyFirstRead: ApplyWhere = (apply) => apply()

/**
 * Where a first read of the church (its whole library) is written: a
 * browser's server writes it in memory and saves it in one write
 * (writeInMemory); the PC writes in place.
 */
export function setFirstReadApply(where: ApplyWhere): void {
  applyFirstRead = where
}

export interface RoundOptions {
  /** Kinds of rows the service doesn't take yet: they stay queued. */
  heldBack: SyncEntityType[]
  /**
   * Reads the whole church again (readAgain): an older version of the app
   * read it here, and skipped what it didn't know.
   */
  readsAgain?: boolean
  /** A write another device announced, read directly when it can be. */
  notice?: ChangeNotice | null
  signal?: AbortSignal
  /** Throws RoundTooLarge past them; null: does it all, however large. */
  limits?: RoundLimits | null
  /** Hears the songs it wrote or removed, a piece at a time. */
  onSongs?: (songIds: number[]) => void
}

/**
 * One pull → merge → apply → push round against the church's bucket. It may
 * be stopped at any moment and run again: what was read counts as read only
 * once its rows are written, and an edit leaves the queue once it is sent.
 */
export async function syncRound(
  identity: CloudIdentity,
  {
    heldBack,
    readsAgain = false,
    notice = null,
    signal,
    limits = null,
    onSongs,
  }: RoundOptions,
): Promise<RoundResult> {
  const cycleStartSeconds = Math.floor(Date.now() / 1000)
  const keepSmall = (rows: number) => {
    if (limits && rows > limits.rows) throw new RoundTooLarge(`${rows} rows`)
  }
  keepSmall(countPendingChanges().total)
  if (limits && readsAgain) throw new RoundTooLarge('the whole church, again')

  // What the version that wrote the rows here didn't know: the church's
  // stands, before any of them is sent without it.
  const unread = unreadNames('cloud')
  if (unread.size > 0 && (identity.seq === 0 || readsAgain)) {
    await takeUpKnownFields(unread)
  }

  const remote = await fetchRemoteChanges(identity, {
    again: readsAgain,
    notice,
    limits,
  })
  // A first read (the church's whole library, from its snapshot or every
  // segment) is the device's own state of the church from now on; so is all
  // its user may read once their rights changed.
  const isNewHere = identity.seq === 0
  const firstRead = isNewHere || remote?.viewChanged === true
  // A church's whole library takes seconds to parse and apply on a phone:
  // the work waiting meanwhile (the page's requests, the live sync's
  // slides) runs before the local rows are read and merged with it. Never
  // after: an edit made between that read and the apply would be lost.
  if (remote && (firstRead || remote.fromSnapshot)) await yieldToRequests()
  const joining = remote?.fromSnapshot === true && isNewHere
  // A server joining a church that already has a library matches its own
  // rows to the church's first, so nothing is duplicated.
  if (joining && remote) {
    await adoptRemoteIdentities(remote.library)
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
  if (!remote && !readsAgain && dirtyKeys.size === 0 && !hasTombstonesToPush) {
    return { outcome: 'unchanged', applied: 0, pushed: false, reported: 0 }
  }

  keepSmall(
    dirtyKeys.size + (hasTombstonesToPush ?? 0) + (remote?.versions.size ?? 0),
  )

  const state = getSyncState()
  // A snapshot read by a server far behind is the whole church: every row
  // is merged, so only what changed is news. Read for the first time, a
  // row not edited here is taken as the church has it (keysToMerge).
  const keys =
    (remote?.fromSnapshot || readsAgain) && !firstRead
      ? undefined
      : keysToMerge(dirtyKeys, remote?.library ?? null, { firstRead })
  const local = await serializeLibrary(
    state.deviceId,
    state.deviceName,
    dirtyKeys,
    keys,
  )
  // The church PC, or a super admin's device: it may write every row.
  const view = remote ? remote.view : identity.readView
  const bases = getEditBases()
  const { merged, applyOps } = mergeLibraries(
    local,
    remote?.library ?? null,
    dirtyKeys,
    cycleStartSeconds,
    {
      bases,
      editedRemotely: editedSinceDeletedHere(remote?.versions),
      unread,
      restores: view === null || view === 'all',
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
  const withdrawnKeys = withdrawn.map((op) => dirtyKey(op.entityType, op.uuid))
  const readOps = firstRead
    ? applyOps.map((op) =>
        op.changeKind === 'added' ? { ...op, silent: true } : op,
      )
    : applyOps
  const apply = () =>
    applyRemoteChanges([...readOps, ...withdrawn], {
      since: sentUpTo,
      deleted: local.tombstones,
      commit: () => {
        if (firstRead || readsAgain) rememberKnownNames('cloud')
        if (!remote) return
        setSyncVersions(remote.versions)
        noteLeftOut('song', remote.library.songs)
        noteLeftOut('schedule', remote.library.schedules)
        forgetSyncVersions(withdrawnKeys)
        saveReadCursor({
          seq: remote.seq,
          headEtag: remote.headEtag,
          readView: remote.view,
        })
      },
      // Nothing here stands on a church read for the first time.
      mergeAgain: new Set(
        remote && !isNewHere
          ? [...remote.versions.keys()].filter(isJoinable).concat(withdrawnKeys)
          : [],
      ),
      sendsRestored: true,
      onSongs,
    })
  const { appliedCount, reportedCount, isOvertaken } =
    firstRead && applyOps.length > 0
      ? await applyFirstRead(apply)
      : await apply()
  if (isOvertaken) {
    logger.debug('A row was edited here as it was read: reading it again')
    return {
      outcome: 'conflict',
      applied: appliedCount,
      pushed: false,
      reported: reportedCount,
    }
  }
  if (remote) {
    identity.seq = remote.seq
    identity.headEtag = remote.headEtag
    identity.readView = remote.view
  }

  // Only edits and deletions made here go up: none (a device that only
  // reads, a first read), nothing to build, and no versions to read. Types
  // the service doesn't take yet stay queued for one that does.
  const changes = (
    dirtyKeys.size > 0 || local.tombstones.length > 0
      ? buildPushChanges(
          merged,
          local,
          dirtyKeys,
          applyOps,
          getSyncVersions(keys),
          getChangeAuthors(),
          { bases, unread, leftOut: listLeftOut(dirtyKeys) },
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
          ? await rollBackRejected(identity, pushed.rejected, local, {
              since: sentUpTo,
              deleted: local.tombstones,
              limits,
              onSongs,
            })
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
  await saveInBackground(() => {
    const db = getRawDatabase()
    db.query(
      `DELETE FROM sync_pending WHERE seq <= ?
         AND entity_type NOT IN (SELECT value FROM json_each(?))`,
    ).run(sentUpTo, JSON.stringify(heldBack))
    settleEditBases(changes)
    for (const type of ['song', 'schedule'] as const) {
      const sent = changes.filter((change) => change.type === type)
      noteLeftOut(
        type,
        sent.flatMap(({ data }) => data ?? []),
      )
    }
    db.query('DELETE FROM sync_tombstones WHERE deleted_at < ?').run(
      cycleStartSeconds - TOMBSTONE_RETENTION_DAYS * 24 * 3600,
    )
  })
  return {
    outcome: 'done',
    applied: appliedCount,
    pushed: changes.length > 0,
    reported: reportedCount,
  }
}
