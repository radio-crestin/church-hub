import { HLS_HEADERS } from './headers'
import { videoNameOf, vttNameOf } from './segmentNames'
import type { HlsUpload } from './types'
import { renderMasterPlaylist } from '../playlist/renderMasterPlaylist'
import { renderMediaPlaylist } from '../playlist/renderMediaPlaylist'

/** The master playlist states the measured peak with this much headroom. */
const BANDWIDTH_HEADROOM = 1.2

/**
 * Lists the segments already in the bucket in its video and subtitles
 * playlists (never one not there yet), then writes the master playlist
 * once the first is up, and again whenever the measured peak passes the
 * bandwidth it states.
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
  upload.listedAt = Date.now()

  if (
    upload.masterBandwidth === 0 ||
    upload.peakBandwidth > upload.masterBandwidth
  ) {
    const stated = Math.max(
      Math.ceil(upload.peakBandwidth * BANDWIDTH_HEADROOM),
      1,
    )
    await bucket.write(
      'index.m3u8',
      renderMasterPlaylist(stated),
      HLS_HEADERS.playlist,
    )
    upload.masterBandwidth = stated
  }
}
