import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import type { HlsUpload } from './types'
import { uploadEvents } from './uploadEvents'
import { uploadPlaylists } from './uploadPlaylists'
import { hlsDirOf } from '../../stream-session'
import { cuesBetween } from '../subtitles/cuesBetween'
import { renderVtt } from '../subtitles/renderVtt'

/**
 * The whole stream's subtitles, timed from its Start: for any source (an
 * OBS → YouTube stream's video is only on YouTube, which takes this file).
 */
function fullVtt(upload: HlsUpload): string {
  const { startedAt } = upload.session
  const end = upload.endedAt ?? Date.now()
  return renderVtt(
    cuesBetween(upload.textChanges, startedAt, end, startedAt),
    null,
  )
}

/**
 * Closes a stopped stream's folder: the playlists end (EXT-X-ENDLIST), the
 * events and full.vtt are written a last time, and the engine's folder
 * here goes, its segments all in the bucket. Safe to run again.
 */
export async function finishUpload(upload: HlsUpload): Promise<void> {
  await uploadPlaylists(upload, true)
  await uploadEvents(upload)

  const subtitles = fullVtt(upload)
  const folder = join(upload.session.localDir, 'subtitles')
  await mkdir(folder, { recursive: true })
  await Bun.write(join(folder, 'full.vtt'), subtitles)
  await upload.bucket.write('subtitles/full.vtt', subtitles, HLS_HEADERS.vtt)

  if (upload.playlist) {
    await rm(hlsDirOf(upload.session), { recursive: true, force: true })
  }
  upload.done = true
}
