import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { decodeSlot } from './decodeSlot'
import { getRoom } from './getRoom'
import { pictureFile } from './pictureFile'
import { requirePicture } from './requirePicture'
import { requireFfmpeg } from '../../livestream/stream-engine/ffmpeg/requireFfmpeg'

const execFileAsync = promisify(execFile)

/** The largest picture decoded (100 MP): a bigger one is refused, not decoded into gigabytes. */
const MAX_PIXELS = 100_000_000

/**
 * A room picture as a JPEG whose longest side is at most `maxSize` pixels,
 * scaled by the bundled FFmpeg so it travels cheaply to an agent or a page;
 * at most two decodes run at once, the others wait.
 */
export async function readPicture(
  roomId: string,
  pictureId: string,
  maxSize: number,
): Promise<Uint8Array> {
  const picture = requirePicture(getRoom(roomId), pictureId)
  // Its own factor, never below 1 px a side: a strip or a 1-px picture still scales.
  const k = `min(1,${maxSize}/max(iw,ih))`
  const scale = `scale='max(1,round(iw*${k}))':'max(1,round(ih*${k}))'`
  const done = await decodeSlot()
  try {
    const { stdout } = await execFileAsync(
      requireFfmpeg(),
      [
        ...['-v', 'error', '-max_pixels', String(MAX_PIXELS)],
        ...['-i', pictureFile(roomId, picture)],
        ...[
          '-frames:v',
          '1',
          '-vf',
          scale,
          '-pix_fmt',
          'yuvj420p',
          '-q:v',
          '4',
        ],
        ...['-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'],
      ],
      { encoding: 'buffer', timeout: 20_000, maxBuffer: 32 * 1024 * 1024 },
    )
    return new Uint8Array(stdout)
  } finally {
    done()
  }
}
