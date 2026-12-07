import type { SyncStore } from '../sync/state/ChurchState'
import { currentSongLink } from './currentSongLink'
import { songLinkKey } from './songLinkKey'

/** Stops a song's link: its page answers 404 from now on, for good. */
export async function unshareSong(
  store: SyncStore,
  churchId: string,
  songUuid: string
): Promise<void> {
  const current = await currentSongLink(store, churchId, songUuid)
  if (current.linkId) await store.states.delete(songLinkKey(current.linkId))
  await store.states.delete(songLinkKey(current.legacyId))
  await store.states.delete(current.recordKey)
}
