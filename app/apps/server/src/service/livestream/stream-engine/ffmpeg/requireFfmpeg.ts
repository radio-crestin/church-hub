import { existsSync } from 'node:fs'

import { getFfmpegPath } from './getFfmpegPath'

/** The FFmpeg executable, or an error that says it is missing and why. */
export function requireFfmpeg(): string {
  const path = getFfmpegPath()
  if (existsSync(path)) return path
  const fix =
    process.env.TAURI_MODE === 'true'
      ? 'reinstall Church Hub'
      : 'run `bun run fetch:ffmpeg` in app/apps/server'
  throw new Error(`FFmpeg is missing (${path}): ${fix}`)
}
