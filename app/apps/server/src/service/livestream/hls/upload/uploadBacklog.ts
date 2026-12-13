import type { HlsUpload } from './types'
import { uploadPlaylists } from './uploadPlaylists'
import { uploadSegment } from './uploadSegment'

/** While catching up, the playlists go up this often, for live viewers. */
const PLAYLISTS_EVERY_MS = 4000
const PLAYLISTS_EVERY_SEGMENTS = 3

/**
 * Uploads every segment the playlist lists and the bucket lacks, in order,
 * and the playlists after them; during a long catch-up (after S3 was down)
 * the playlists also go up every few segments, so viewers move on too.
 * `onProgress` hears each segment.
 */
export async function uploadBacklog(
  upload: HlsUpload,
  onProgress: () => void,
): Promise<void> {
  const listedHere = upload.playlist?.segments.length ?? 0
  while (upload.uploaded < listedHere) {
    await uploadSegment(upload)
    const due =
      upload.uploaded - upload.listed >= PLAYLISTS_EVERY_SEGMENTS ||
      Date.now() - upload.listedAt >= PLAYLISTS_EVERY_MS
    if (due && upload.uploaded < listedHere) {
      await uploadPlaylists(upload, false)
    }
    onProgress()
  }
  if (upload.listed < upload.uploaded) await uploadPlaylists(upload, false)
}
