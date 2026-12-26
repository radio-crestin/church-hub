import { churchPrefix } from '../churchPrefix'
import { gunzipJson, gzipJson } from '../gzipJson'
import { loadLibrary } from '../loadLibrary'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import type { Segment, Snapshot } from '../types'
import { filterSegment, filterSnapshot } from './filterLibrary'
import { addProgramSongs, withProgramSongs } from './programSongs'
import type { ReadView } from './readView'
import { rightsSeq, rightsSnapshotKey } from './rightsHead'

const LIBRARY_FILE = /^(snap|log)\/(\d+)-[A-Za-z0-9_-]+\.json\.gz$/

/**
 * A snapshot or segment as the device may read it, gzipped; null for one
 * it has no use for: not there, or from before its rights last changed.
 */
export async function readDeviceFile(
  store: SyncStore,
  state: ChurchState,
  userView: ReadView,
  file: string
): Promise<Uint8Array<ArrayBuffer> | null> {
  const [, kind, digits] = file.match(LIBRARY_FILE) ?? []
  if (!kind) return null
  const seq = Number(digits)
  const since = rightsSeq(state, userView)
  if (kind === 'snap' ? seq < since : seq <= since) return null
  const programs = await withProgramSongs(store, state, userView)
  const view = programs?.view ?? userView
  if (file === rightsSnapshotKey(since)) {
    if ((state.snapshot?.seq ?? 0) > since) return null
    return gzipJson(filterSnapshot(await loadLibrary(store.bucket, state, since), view))
  }

  const object = await store.bucket.get(`${churchPrefix(state.id, state.pathSecret)}/${file}`)
  if (!object) return null
  if (view.whole) return new Uint8Array(object.bytes)
  if (kind === 'snap') {
    return gzipJson(filterSnapshot(await gunzipJson<Snapshot>(object.bytes), view))
  }
  const segment = await gunzipJson<Segment>(object.bytes)
  return gzipJson(
    filterSegment(programs ? addProgramSongs(segment, programs.library) : segment, view)
  )
}
