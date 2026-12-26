import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { type VideoFile, videoFilePathOf } from './videoFile'
import { createLogger } from '../../utils/logger'
import { progressPathOf } from '../livestream/hls'
import { streamsRoot } from '../livestream/stream-session'

const logger = createLogger('church-videos')

/**
 * The videos a crash or a restart left behind: not published as they are,
 * or still "live" though no stream runs. Those ended when their upload last
 * moved. Read at once at start, before the uploads resume and move it.
 */
export function findUnfinishedVideos(): {
  localDir: string
  file: VideoFile
}[] {
  const root = streamsRoot()
  if (!existsSync(root)) return []
  const found = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const localDir = join(root, entry.name)
    const path = videoFilePathOf(localDir)
    if (!entry.isDirectory() || !existsSync(path)) continue
    try {
      const file = JSON.parse(readFileSync(path, 'utf8')) as VideoFile
      if (file.isPublished && file.video.endedAt !== null) continue
      if (file.video.endedAt === null) {
        const progress = progressPathOf(localDir)
        const last = statSync(existsSync(progress) ? progress : path).mtimeMs
        file.video.endedAt = Math.max(file.video.startedAt, Math.round(last))
        file.isPublished = false
      }
      found.push({ localDir, file })
    } catch (error) {
      logger.warning(`${entry.name}: its video file is unreadable: ${error}`)
    }
  }
  return found
}
