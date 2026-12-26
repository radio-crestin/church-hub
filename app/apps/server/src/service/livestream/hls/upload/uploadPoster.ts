import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import { removeQuietly } from './removeQuietly'
import type { HlsUpload } from './types'
import { createLogger } from '../../../../utils/logger'
import { runFfmpeg } from '../../stream-engine/ffmpeg/runFfmpeg'
import { getStreamSession, updateStreamSession } from '../../stream-session'

const logger = createLogger('hls-upload')

/**
 * The segments a picture is taken from: one early (about 12 s in), so the
 * video soon has one, and one about 10 minutes in, past the "starting
 * soon" slide.
 */
const POSTER_SEGMENTS = new Set([3, 150])

/**
 * Takes the video's picture from a segment still here, puts it in the
 * bucket and on the running session. Only a picture: without one the
 * upload goes on.
 */
export async function uploadPoster(
  upload: HlsUpload,
  index: number,
  segmentPath: string,
): Promise<void> {
  if (!POSTER_SEGMENTS.has(index)) return
  const { session } = upload
  const name = `poster-${index}.jpg`
  const path = join(session.localDir, name)
  try {
    const { code, stderr } = await runFfmpeg([
      ...['-loglevel', 'error', '-y', '-i', segmentPath],
      ...['-frames:v', '1', '-vf', 'scale=min(1280\\,iw):-2', '-q:v', '4'],
      path,
    ])
    if (code !== 0)
      throw new Error(stderr.trim() || `FFmpeg exited with ${code}`)
    await upload.bucket.write(name, Bun.file(path), HLS_HEADERS.poster)
    if (getStreamSession()?.id === session.id) {
      updateStreamSession({ posterUrl: upload.bucket.publicUrl(name) })
    }
  } catch (error) {
    logger.warning(
      `${session.folder}: no picture from segment ${index}: ${error}`,
    )
  } finally {
    await removeQuietly(path)
  }
}
