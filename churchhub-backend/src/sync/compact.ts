import { churchPrefix } from './churchPrefix'
import { loadLibrary } from './loadLibrary'
import { pruneObjects } from './pruneObjects'
import { publishHead } from './publishHead'
import { pruneVersions } from './pruneVersions'
import type { ChurchState, SyncStore } from './state/ChurchState'
import { updateChurch } from './state/updateChurch'
import { writeSnapshot } from './writeSnapshot'

/**
 * How many segments a snapshot holds stay readable after it (history): a
 * device behind by up to this many writes downloads them, not the whole
 * library (a song's edit is a few kB; a church's library, megabytes).
 */
export const HISTORY_SEGMENTS = 200

/**
 * Writes a snapshot of the whole library at the latest segment and points
 * head.json at it, so a new device downloads one file instead of every
 * segment; the segments it holds move to the history, the latest
 * HISTORY_SEGMENTS kept for devices behind it. Then deletes what neither
 * head.json nor the previous one still lists: the service cleans up after
 * itself, so no lifecycle rule can remove a segment a reader may need.
 * The deletes past the tombstones' retention leave the church's versions.
 * Returns the snapshot's seq.
 */
export async function compact(
  store: SyncStore,
  churchId: string
): Promise<{ snapshotSeq: number; state: ChurchState }> {
  let previous = 0
  const { state, etag } = await updateChurch(
    store,
    churchId,
    async (church) => {
      previous = church.snapshot?.seq ?? 0
      if (church.seq === previous) return null

      const snapshot = await loadLibrary(store.bucket, church)
      const prefix = churchPrefix(church.id, church.pathSecret)
      const key = await writeSnapshot(store.bucket, prefix, snapshot)
      church.snapshot = { seq: snapshot.seq, key }
      church.versions = pruneVersions(church.versions, snapshot)
      church.history = [
        ...(church.history ?? []),
        ...church.segments.filter((ref) => ref.seq <= snapshot.seq),
      ].slice(-HISTORY_SEGMENTS)
      church.segments = church.segments.filter((ref) => ref.seq > snapshot.seq)
      church.updatedAt = Math.floor(Date.now() / 1000)
      return {
        next: church,
        result: snapshot.seq,
        undo: () => store.bucket.delete(`${prefix}/${key}`),
      }
    }
  )
  await publishHead(store, state, etag)
  const oldestKept = state.history?.[0]?.seq ?? previous + 1
  await pruneObjects(store.bucket, churchPrefix(state.id, state.pathSecret), {
    snapshotsBefore: previous,
    segmentsUpTo: Math.min(previous, oldestKept - 1),
  })
  return { snapshotSeq: state.snapshot?.seq ?? 0, state }
}
