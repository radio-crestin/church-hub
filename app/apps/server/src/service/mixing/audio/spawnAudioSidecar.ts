import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Subprocess } from 'bun'

import { AudioProcessError } from './audioProcessError'
import { getAudioProcessPath } from './getAudioProcessPath'
import { getDataDir } from '../../../utils/paths'
import { readLines } from '../../livestream/stream-engine/process/readLines'
import { analysisPaths } from '../analysis/analysisPaths'
import { mixingLogger } from '../logger'

export type AudioSidecar = Subprocess<'pipe', 'pipe', 'pipe'>

const DEBUG =
  process.env.MIXING_DEBUG === 'true' || process.env.DEBUG === 'true'

/** Its stderr line `[level] message` into the mixing log. */
function logLine(line: string): void {
  const match = /^\[(\w+)\] (.*)$/.exec(line)
  const level = match?.[1] ?? 'info'
  const message = `audio: ${match?.[2] ?? line}`
  if (level === 'error') mixingLogger.error(message)
  else if (level === 'warning') mixingLogger.warn(message)
  else if (level === 'info') mixingLogger.info(message)
  else mixingLogger.debug(message)
}

/**
 * Starts the audio process (an args array, never a shell). It serves
 * requests on stdin until stdin closes, so it never outlives the server.
 * Its log level follows CHURCH_HUB_AUDIO_LOG, else MIXING_DEBUG/DEBUG; its
 * modules keep their files (fx's plug-in scan) in <data>/mixing/audio, and
 * room-mode solutions are cached in the app's data folder.
 */
export function spawnAudioSidecar(): AudioSidecar {
  const path = getAudioProcessPath()
  if (!existsSync(path)) {
    const fix =
      process.env.TAURI_MODE === 'true'
        ? 'reinstall Church Hub'
        : 'run `bun run build:audio` in app/apps/server'
    throw new AudioProcessError(
      'unavailable',
      `The audio process is missing (${path}): ${fix}`,
    )
  }
  const proc = Bun.spawn([path], {
    env: {
      ...process.env,
      CHURCH_HUB_AUDIO_LOG:
        process.env.CHURCH_HUB_AUDIO_LOG ?? (DEBUG ? 'debug' : 'info'),
      CHURCH_HUB_AUDIO_DATA_DIR: join(getDataDir(), 'mixing', 'audio'),
      CHURCH_HUB_ROOM_MODES_CACHE: analysisPaths().roomModesCache,
    },
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  })
  void readLines(proc.stderr, logLine, (length) =>
    mixingLogger.warn('audio: a log line over 1 MiB, dropped', { length }),
  )
  return proc
}
