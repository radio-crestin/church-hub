import { hardwareEncoders } from './hardwareEncoders'
import { videoEncoderArgs } from './videoEncoderArgs'
import { createLogger } from '../../../../utils/logger'
import { runFfmpeg } from '../ffmpeg/runFfmpeg'
import type { VideoEncoder } from '../types'

const logger = createLogger('stream-engine')

/** Whether `encoder` encodes a short test clip here (the GPU is there and free). */
async function encodes(encoder: VideoEncoder): Promise<boolean> {
  const { global, output } = videoEncoderArgs(encoder, {
    bitrateKbps: 1000,
    fps: 30,
    filters: [],
  })
  const run = await runFfmpeg([
    '-loglevel',
    'error',
    ...global,
    '-f',
    'lavfi',
    '-i',
    'color=size=320x180:rate=30:duration=0.2',
    ...output,
    '-f',
    'null',
    '-',
  ])
  if (run.code !== 0) {
    logger.verbose(`${encoder} is not usable here: ${run.stderr.trim()}`)
  }
  return run.code === 0
}

let picked: Promise<VideoEncoder> | null = null

/**
 * The encoder the camera source uses: the first hardware encoder that works
 * on this computer, else libx264. Tried once per server run.
 */
export function pickVideoEncoder(): Promise<VideoEncoder> {
  picked ??= (async () => {
    for (const encoder of hardwareEncoders()) {
      if (await encodes(encoder)) {
        logger.info(`Video encoder: ${encoder} (hardware)`)
        return encoder
      }
    }
    logger.warning('No hardware video encoder works here: using libx264')
    return 'libx264' as const
  })()
  // A failed probe (FFmpeg missing) is tried again next time.
  picked.catch(() => {
    picked = null
  })
  return picked
}
