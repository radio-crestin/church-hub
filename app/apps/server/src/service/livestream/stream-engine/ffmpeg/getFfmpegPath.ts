import { dirname, join } from 'node:path'

import { FFMPEG_BINARY, ffmpegBinFile } from './ffmpegBinFile'
import { hostTargetTriple } from './hostTargetTriple'

/**
 * The FFmpeg executable to run.
 * - The desktop app: Tauri's `externalBin` puts it next to the sidecar on
 *   every OS (macOS `Contents/MacOS/`, Windows the install folder, Linux
 *   `usr/bin/`), named without its target triple.
 * - Dev and e2e: where scripts/fetch-ffmpeg.ts put it, app/tauri/bin, or a
 *   spec's stand-in (CHURCH_HUB_TEST_FFMPEG: a camera in use, unplugged…).
 */
export function getFfmpegPath(): string {
  if (process.env.TAURI_MODE === 'true') {
    const extension = process.platform === 'win32' ? '.exe' : ''
    return join(dirname(process.execPath), `${FFMPEG_BINARY}${extension}`)
  }
  if (process.env.CHURCH_HUB_TEST_FFMPEG)
    return process.env.CHURCH_HUB_TEST_FFMPEG
  // This file is app/apps/server/src/service/livestream/stream-engine/ffmpeg/.
  const app = join(import.meta.dir, '..', '..', '..', '..', '..', '..', '..')
  return join(app, 'tauri', 'bin', ffmpegBinFile(hostTargetTriple()))
}
