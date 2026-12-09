import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { updateMediaIndex } from './updateMediaIndex'

/**
 * Takes a file out of the church's media: its id is remembered as deleted
 * (devices delete their copies, and the church PC never lists it again),
 * and its object goes after a grace period, unless another id shares it
 * (updateMediaIndex). Deleting it again, or an unknown id, changes nothing.
 */
export async function deleteMediaItem(
  store: SyncStore,
  state: ChurchState,
  id: string
): Promise<void> {
  const prefix = churchPrefix(state.id, state.pathSecret)
  await updateMediaIndex(store.bucket, prefix, (index) => {
    const entry = index.media[id]
    if (!entry) return
    delete index.media[id]
    index.deleted[id] = { hash: entry.hash, deletedAt: Math.floor(Date.now() / 1000) }
  })
}
