import { churchPrefix } from './churchPrefix'
import type { ChurchState, SyncStore } from './state/ChurchState'

/** Where the church is read from now, after a write or a rotation. */
export function readLocation(store: SyncStore, state: ChurchState) {
  return {
    pathSecret: state.pathSecret,
    readUrl: store.bucket.publicUrl(churchPrefix(state.id, state.pathSecret)),
  }
}
