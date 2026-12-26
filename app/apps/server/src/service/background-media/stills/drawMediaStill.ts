import { execFile } from 'node:child_process'
import { constants, setPriority } from 'node:os'

import { UnreadableMediaError } from './UnreadableMediaError'
import { requireFfmpeg } from '../../livestream/stream-engine/ffmpeg/requireFfmpeg'

/** Widest still kept: thumbnails are far smaller. */
const MAX_WIDTH = 640
/** A file on a disk or link this slow gets no still, and holds up no other. */
const TIMEOUT_MS = 15_000

const FIT = `scale=w='min(${MAX_WIDTH},iw)':h='max(1,round(ih*min(1,${MAX_WIDTH}/iw)))'`

/**
 * Draws the first frame of an image or video (`source`: a path or URL) to
 * the WebP file `target`, in a process of its own that gives way to the
 * app's: the server, the slides and the music carry on meanwhile. Rejects
 * with an UnreadableMediaError for a broken file; no error holds `source`,
 * which may be the church's secret address.
 */
export function drawMediaStill(source: string, target: string): Promise<void> {
  const ffmpeg = requireFfmpeg()
  return new Promise((resolve, reject) => {
    const child = execFile(
      ffmpeg,
      [
        ...['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'],
        ...['-threads', '1', '-i', source],
        ...['-frames:v', '1', '-vf', FIT],
        ...['-c:v', 'libwebp', '-quality', '75', '-f', 'webp', target],
      ],
      { timeout: TIMEOUT_MS, windowsHide: true },
      (error) => {
        if (!error) return resolve()
        if (error.killed) return reject(new Error('FFmpeg timed out'))
        reject(
          typeof error.code === 'number'
            ? new UnreadableMediaError(`FFmpeg ended with ${error.code}`)
            : new Error(`FFmpeg did not start (${error.code})`),
        )
      },
    )
    if (!child.pid) return
    try {
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
    } catch {
      // Already over, or the OS refuses: it runs as any other process.
    }
  })
}
