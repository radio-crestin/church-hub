import { dirname, join } from 'node:path'

import { hostTargetTriple } from '../../../livestream/stream-engine/ffmpeg/hostTargetTriple'

/** The audio daemon CH-292 bundles; its `fx.*` actions are the Host FX engine. */
const ENGINE_BINARY = 'church-hub-audio'

/**
 * The audio engine's executable.
 * - `CHURCH_HUB_HOSTFX_ENGINE`: a build to use instead (the `hostfx-dev`
 *   stand-in until church-hub-audio routes `fx.*`).
 * - The desktop app: Tauri's `externalBin` puts it next to the sidecar on
 *   every OS, named without its target triple.
 * - Dev: app/tauri/bin, named `church-hub-audio-<triple>[.exe]`.
 */
export function engineBinaryPath(): string {
  const override = process.env.CHURCH_HUB_HOSTFX_ENGINE
  if (override) return override
  const extension = process.platform === 'win32' ? '.exe' : ''
  if (process.env.TAURI_MODE === 'true') {
    return join(dirname(process.execPath), `${ENGINE_BINARY}${extension}`)
  }
  // This file is app/apps/server/src/service/mixing/hostfx/engine/.
  const app = join(import.meta.dir, '..', '..', '..', '..', '..', '..', '..')
  return join(
    app,
    'tauri',
    'bin',
    `${ENGINE_BINARY}-${hostTargetTriple()}${extension}`,
  )
}
