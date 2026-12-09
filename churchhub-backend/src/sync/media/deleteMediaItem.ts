import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { BUILT_IN_MEDIA_IDS } from './builtInMedia'
import { updateMediaIndex } from './updateMediaIndex'

/**
 * Takes a file out of the church's media: its id is remembered as deleted
 * (devices delete their copies, and the church PC never lists it again),
 * and its object goes after a grace period, unless another id shares it
 * (updateMediaIndex). A built-in file (never uploaded) is remembered as
 * deleted too. Deleting it again, or an unknown id, changes nothing.
 */
export async function deleteMediaItem(
  store: SyncStore,
  state: ChurchState,
  id: string
): Promise<void> {
  const prefix = churchPrefix(state.id, state.pathSecret)
  await updateMediaIndex(store.bucket, prefix, (index) => {
    const deletedAt = Math.floor(Date.now() / 1000)
    const entry = index.media[id]
    if (entry) {
      delete index.media[id]
      index.deleted[id] = { hash: entry.hash, deletedAt }
    } else if (BUILT_IN_MEDIA_IDS.has(id) && !index.deleted[id]) {
      index.deleted[id] = { deletedAt }
    }
  })
}
