import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { getRoom } from './getRoom'
import { pictureFile } from './pictureFile'
import { requirePicture } from './requirePicture'
import { requireFfmpeg } from '../../livestream/stream-engine/ffmpeg/requireFfmpeg'

const execFileAsync = promisify(execFile)

/**
 * A room picture as a JPEG whose longest side is at most `maxSize` pixels,
 * scaled by the bundled FFmpeg so it travels cheaply to an agent or a page.
 */
export async function readPicture(
  roomId: string,
  pictureId: string,
  maxSize: number,
): Promise<Uint8Array> {
  const picture = requirePicture(getRoom(roomId), pictureId)
  const scale = `scale='min(${maxSize},iw)':'min(${maxSize},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`
  const { stdout } = await execFileAsync(
    requireFfmpeg(),
    [
      ...['-v', 'error', '-i', pictureFile(roomId, picture)],
      ...['-frames:v', '1', '-vf', scale, '-pix_fmt', 'yuvj420p', '-q:v', '4'],
      ...['-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'],
    ],
    { encoding: 'buffer', timeout: 20_000, maxBuffer: 32 * 1024 * 1024 },
  )
  return new Uint8Array(stdout)
}
