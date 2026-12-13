import { readLocalPlaylist } from './readLocalPlaylist'
import type { HlsUpload } from './types'

/**
 * Reads the engine's playlist again; returns whether it lists segments it
 * didn't before (and notes when).
 */
export async function refreshPlaylist(upload: HlsUpload): Promise<boolean> {
  const playlist = await readLocalPlaylist(upload.session)
  if (!playlist) return false
  const known = upload.playlist?.segments.length ?? 0
  upload.playlist = playlist
  if (playlist.segments.length <= known) return false
  upload.lastNewSegmentAt = Date.now()
  return true
}
