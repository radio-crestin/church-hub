import { forgetFfmpegPid, readFfmpegPid } from './ffmpegPidFile'
import { createLogger } from '../../../../utils/logger'
import { executableNameOf } from '../../../../utils/process/executableNameOf'
import { FFMPEG_BINARY } from '../ffmpeg/ffmpegBinFile'

const logger = createLogger('stream-engine')

/** church-hub-ffmpeg as installed, or church-hub-ffmpeg-<triple>[.exe] in dev. */
const isOurFfmpeg = (name: string | null) =>
  name !== null &&
  (name.replace(/\.exe$/i, '') === FFMPEG_BINARY ||
    name.startsWith(`${FFMPEG_BINARY}-`))

/**
 * At start: the stream FFmpeg of a server that died without stopping it
 * (a force quit, a crash) still streams and holds the ingest port; it is
 * stopped, if that pid's executable is still a church-hub-ffmpeg.
 */
export function killOrphanedFfmpeg(): void {
  const pid = readFfmpegPid()
  if (!pid) return
  forgetFfmpegPid()
  if (!isOurFfmpeg(executableNameOf(pid))) return
  logger.warning(`Stopping the stream FFmpeg a previous run left (pid ${pid})`)
  try {
    process.kill(pid, 'SIGKILL')
  } catch (error) {
    logger.warning(`It ended on its own meanwhile: ${error}`)
  }
}
