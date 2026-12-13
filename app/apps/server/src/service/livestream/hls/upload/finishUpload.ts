import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import { readLocalPlaylist } from './readLocalPlaylist'
import { removeQuietly } from './removeQuietly'
import { saveEvents } from './saveEvents'
import type { HlsUpload } from './types'
import { uploadEvents } from './uploadEvents'
import { uploadPlaylists } from './uploadPlaylists'
import { saveUploadProgress } from './uploadProgress'
import { createLogger } from '../../../../utils/logger'
import { hlsDirOf } from '../../stream-session'
import { cuesBetween } from '../subtitles/cuesBetween'
import { renderVtt } from '../subtitles/renderVtt'

const logger = createLogger('hls-upload')

/**
 * The whole stream's subtitles, timed from its 0:00 on YouTube (when
 * `stream.started` went out, after OBS started): for any source, as YouTube
 * takes this file for the video.
 */
function fullVtt(upload: HlsUpload): string {
  const zero = upload.zeroAt ?? upload.session.startedAt
  const end = upload.endedAt ?? Date.now()
  return renderVtt(cuesBetween(upload.textChanges, zero, end, zero), null)
}

/**
 * The engine's folder goes once every segment it lists is in the bucket;
 * one it listed since is kept, never lost.
 */
async function removeLocalHls(upload: HlsUpload): Promise<void> {
  const playlist = await readLocalPlaylist(upload.session)
  if (!playlist) return
  if (playlist.segments.length > upload.uploaded) {
    logger.warning(
      `${upload.session.folder}: kept hls/, it lists segments not uploaded`,
    )
    return
  }
  await removeQuietly(hlsDirOf(upload.session))
}

/**
 * Closes a stopped stream's folder: the playlists end (EXT-X-ENDLIST), the
 * events and full.vtt are written a last time (here and in the bucket),
 * the progress here says done, and the engine's folder goes. Safe to run
 * again.
 */
export async function finishUpload(upload: HlsUpload): Promise<void> {
  await uploadPlaylists(upload, true)
  await saveEvents(upload)
  await uploadEvents(upload)

  const subtitles = fullVtt(upload)
  const folder = join(upload.session.localDir, 'subtitles')
  await mkdir(folder, { recursive: true })
  await Bun.write(join(folder, 'full.vtt'), subtitles)
  await upload.bucket.write('subtitles/full.vtt', subtitles, HLS_HEADERS.vtt)

  upload.done = true
  await saveUploadProgress(upload)
  await removeLocalHls(upload)
}
