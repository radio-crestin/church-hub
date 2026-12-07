import type { SyncStore } from '../sync/state/ChurchState'
import { currentSongLink } from './currentSongLink'
import { newSongLinkId } from './songLinkId'
import { songLinkKey } from './songLinkKey'
import type { SharedSong, SharedSongInput } from './types'

const PRIVATE = { contentType: 'application/json', cacheControl: 'no-store' }
const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

/**
 * Keeps the song for its link and returns the link id: the song's current
 * link when it has one (sharing again updates its page), else a new random
 * one, so a link once stopped never opens again.
 */
export async function shareSong(
  store: SyncStore,
  churchId: string,
  songUuid: string,
  input: SharedSongInput
): Promise<string> {
  const current = await currentSongLink(store, churchId, songUuid)
  const linkId = current.linkId ?? newSongLinkId()
  const song: SharedSong = {
    format: 'church-hub-shared-song',
    version: 1,
    churchId,
    songUuid,
    ...input,
    sharedAt: Date.now(),
  }
  await store.states.put(songLinkKey(linkId), json(song), PRIVATE)
  if (current.linkId === null) {
    await store.states.put(current.recordKey, json({ linkId }), PRIVATE)
  }
  return linkId
}
