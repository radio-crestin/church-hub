import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ffmpegBinFile } from '../../../server/src/service/livestream/stream-engine/ffmpeg/ffmpegBinFile'
import { hostTargetTriple } from '../../../server/src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'

const APP_DIR = fileURLToPath(new URL('../../../..', import.meta.url))

/**
 * The FFmpeg the app bundles (fetched into app/tauri/bin by `bun install`),
 * for a spec's stand-ins: a YouTube RTMP receiver, an OBS pushing a stream.
 */
export const TEST_FFMPEG = join(
  APP_DIR,
  'tauri',
  'bin',
  ffmpegBinFile(hostTargetTriple()),
)
