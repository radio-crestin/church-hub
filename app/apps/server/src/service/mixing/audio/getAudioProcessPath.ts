import { dirname, join } from 'node:path'

import { AUDIO_PROCESS_BINARY, audioProcessFile } from './audioProcessFile'
import { hostTargetTriple } from '../../livestream/stream-engine/ffmpeg/hostTargetTriple'

/**
 * The audio process to run.
 * - The desktop app: Tauri's `externalBin` puts it next to the sidecar on
 *   every OS (macOS `Contents/MacOS/`, Windows the install folder, Linux
 *   `usr/bin/`), named without its target triple.
 * - Dev and e2e: where scripts/build-audio.ts put it, app/tauri/bin.
 */
export function getAudioProcessPath(): string {
  if (process.env.TAURI_MODE === 'true') {
    const extension = process.platform === 'win32' ? '.exe' : ''
    return join(
      dirname(process.execPath),
      `${AUDIO_PROCESS_BINARY}${extension}`,
    )
  }
  // This file is app/apps/server/src/service/mixing/audio/.
  const app = join(import.meta.dir, '..', '..', '..', '..', '..', '..')
  return join(app, 'tauri', 'bin', audioProcessFile(hostTargetTriple()))
}
