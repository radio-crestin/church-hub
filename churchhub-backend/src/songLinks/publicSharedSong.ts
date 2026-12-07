import { sha256Hex } from '../library/sha256Hex'
import type { PublicSharedSong, SharedSong } from './types'

/**
 * What a song's public page gets: the song, without the church it comes
 * from. `churchMatch` lets a device of that church, which knows its id,
 * recognise its own song: SHA-256 of `song-link-church:<churchId>:<linkId>`.
 */
export async function publicSharedSong(
  { churchId, ...song }: SharedSong,
  linkId: string
): Promise<PublicSharedSong> {
  const match = `song-link-church:${churchId}:${linkId}`
  return {
    ...song,
    churchMatch: await sha256Hex(new TextEncoder().encode(match)),
  }
}
