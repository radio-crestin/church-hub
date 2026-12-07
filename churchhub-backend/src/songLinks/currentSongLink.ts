import type { SyncStore } from '../sync/state/ChurchState'
import { legacySongLinkId } from './songLinkId'
import { songLinkKey, songLinkOfSongKey } from './songLinkKey'

export interface CurrentSongLink {
  /** Where the song's link is recorded. */
  recordKey: string
  /** The id its link had before links were random. */
  legacyId: string
  /** Its link, or null when the song isn't shared. */
  linkId: string | null
}

/** A church's song's link, if it is shared. */
export async function currentSongLink(
  store: SyncStore,
  churchId: string,
  songUuid: string
): Promise<CurrentSongLink> {
  const legacyId = await legacySongLinkId(churchId, songUuid, store.secret)
  const recordKey = songLinkOfSongKey(legacyId)
  const record = await store.states.get(recordKey)
  if (record) {
    const { linkId } = JSON.parse(new TextDecoder().decode(record.bytes)) as {
      linkId: string
    }
    return { recordKey, legacyId, linkId }
  }
  // Shared before links were random: that link stays the song's.
  const legacy = await store.states.etag(songLinkKey(legacyId))
  return { recordKey, legacyId, linkId: legacy ? legacyId : null }
}
