import type { ChurchState } from '../state/ChurchState'
import type { Head } from '../types'
import { type ReadView, viewName } from './readView'

/**
 * The seq of the last change to what the user may do: their account's, or
 * their role's. What a device read before it was filtered by other rights.
 */
export function rightsSeq(state: ChurchState, view: ReadView): number {
  const keys = [`user:${view.userId}`, `role:${view.roleId}`]
  return Math.max(...keys.map((key) => Math.abs(state.versions[key] ?? 0)))
}

/** The snapshot made for a device when its rights changed after the church's last one. */
export const rightsSnapshotKey = (seq: number) => `snap/${seq}-rights.json.gz`

/**
 * head.json for one user's devices: the church's, starting at the last
 * change of their rights. A device that read up to before it finds no
 * segments to catch up with, so it reads the snapshot again, with the rows
 * its rights hold now; `view` tells it to drop the others.
 */
export function rightsHead(state: ChurchState, view: ReadView): Head {
  const since = rightsSeq(state, view)
  const snapshot =
    state.snapshot && state.snapshot.seq >= since
      ? state.snapshot
      : { seq: since, key: rightsSnapshotKey(since) }
  const all = [...(state.history ?? []), ...state.segments].filter((ref) => ref.seq > since)
  return {
    schemaVersion: 1,
    seq: state.seq,
    snapshot,
    segments: all.filter((ref) => ref.seq > snapshot.seq),
    history: all.filter((ref) => ref.seq <= snapshot.seq),
    view: viewName(view),
  }
}
