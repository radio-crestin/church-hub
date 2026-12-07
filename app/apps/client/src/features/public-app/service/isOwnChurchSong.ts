import type { SharedSong } from './sharedSong'

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

/**
 * Whether a shared song is this device's church's own. The service never
 * says which church shared it, only `churchMatch`, the SHA-256 of
 * `song-link-church:<churchId>:<linkId>`, which only a device that knows
 * the church id can check. A service not yet updated sends `churchId`.
 */
export async function isOwnChurchSong(
  song: SharedSong,
  churchId: string,
  linkId: string,
): Promise<boolean> {
  if (song.churchMatch) {
    return (
      song.churchMatch ===
      (await sha256Hex(`song-link-church:${churchId}:${linkId}`))
    )
  }
  return song.churchId === churchId
}
