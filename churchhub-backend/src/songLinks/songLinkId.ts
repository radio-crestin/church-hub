import { hashToken } from '../sync/hashToken'

/**
 * The id links had before each share got a random one (newSongLinkId):
 * keyed by the service's secret. Links made then keep it; it also names
 * where a song's current link is recorded (songLinkOfSongKey).
 */
export async function legacySongLinkId(
  churchId: string,
  songUuid: string,
  secret: string
): Promise<string> {
  const hash = await hashToken(`song-link:${churchId}:${songUuid}`, secret)
  return hash.slice(0, 32)
}

/** A new share's link id: 128 random bits, unrelated to the church or song. */
export function newSongLinkId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
