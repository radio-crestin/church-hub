import type { ChurchState, SyncStore } from '../state/ChurchState'
import type { MediaUploadRequest } from './parseMediaUpload'
import { stagedMediaKey } from './stagedMediaKey'
import { verifyNewMedia } from './verifyStoredMedia'

/**
 * Moves an uploaded file into the church's media (`key`), once it is the
 * file its upload was signed for (verifyNewMedia); false when none waits.
 * Stopped midway, the next call takes it again.
 */
export async function takeStagedMedia(
  store: SyncStore,
  state: ChurchState,
  file: MediaUploadRequest,
  key: string
): Promise<boolean> {
  const staged = stagedMediaKey(state.id, file.hash)
  if (!(await verifyNewMedia(store, state, staged, file))) return false
  await store.bucket.copy(staged, key)
  await store.bucket.delete(staged)
  return true
}
