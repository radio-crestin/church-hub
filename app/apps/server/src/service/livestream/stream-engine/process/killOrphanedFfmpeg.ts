import { execFileSync } from 'node:child_process'

import { forgetFfmpegPid, readFfmpegPid } from './ffmpegPidFile'
import { createLogger } from '../../../../utils/logger'
import { FFMPEG_BINARY } from '../ffmpeg/ffmpegBinFile'

const logger = createLogger('stream-engine')

/** The command line of process `pid` (empty when it is gone). */
function commandOf(pid: number): string {
  const [command, args] =
    process.platform === 'win32'
      ? ['tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']]
      : ['ps', ['-p', String(pid), '-o', 'command=']]
  try {
    return execFileSync(command, args, {
      stdio: 'pipe',
      timeout: 5000,
    }).toString()
  } catch {
    // ps exits 1 when there is no such process.
    return ''
  }
}

/**
 * At start: the stream FFmpeg of a server that died without stopping it
 * (a force quit, a crash) still streams and holds the RTMP port; it is
 * stopped, if that pid is still a church-hub-ffmpeg.
 */
export function killOrphanedFfmpeg(): void {
  const pid = readFfmpegPid()
  if (!pid) return
  forgetFfmpegPid()
  if (!commandOf(pid).includes(FFMPEG_BINARY)) return
  logger.warning(`Stopping the stream FFmpeg a previous run left (pid ${pid})`)
  try {
    process.kill(pid, 'SIGKILL')
  } catch (error) {
    logger.warning(`It ended on its own meanwhile: ${error}`)
  }
}
