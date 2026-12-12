import { HLS_HEADERS } from './headers'
import { videoNameOf, vttNameOf } from './segmentNames'
import type { HlsUpload } from './types'
import { renderMasterPlaylist } from '../playlist/renderMasterPlaylist'
import { renderMediaPlaylist } from '../playlist/renderMediaPlaylist'

/** The master playlist is written again when the peak grows past this. */
const BANDWIDTH_GROWTH = 1.25

/**
 * Lists the segments already in the bucket in its video and subtitles
 * playlists (never one not there yet), then writes the master playlist
 * once the first is up, and again when the peak bandwidth grew a lot.
 */
export async function uploadPlaylists(
  upload: HlsUpload,
  ended: boolean,
): Promise<void> {
  const { playlist, bucket } = upload
  if (!playlist || upload.uploaded === 0) return
  const segments = playlist.segments.slice(0, upload.uploaded)

  await bucket.write(
    'video/index.m3u8',
    renderMediaPlaylist(playlist, segments, { ended, uriOf: videoNameOf }),
    HLS_HEADERS.playlist,
  )
  await bucket.write(
    'subtitles/index.m3u8',
    renderMediaPlaylist(playlist, segments, { ended, uriOf: vttNameOf }),
    HLS_HEADERS.playlist,
  )
  upload.listed = segments.length

  const isUp = upload.masterBandwidth > 0
  if (
    !isUp ||
    upload.peakBandwidth > upload.masterBandwidth * BANDWIDTH_GROWTH
  ) {
    await bucket.write(
      'index.m3u8',
      renderMasterPlaylist(upload.peakBandwidth),
      HLS_HEADERS.playlist,
    )
    upload.masterBandwidth = Math.max(upload.peakBandwidth, 1)
  }
}
