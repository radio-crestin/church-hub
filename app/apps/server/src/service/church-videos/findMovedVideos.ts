import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { type VideoFile, videoFilePathOf } from './videoFile'
import { createLogger } from '../../utils/logger'
import { atHlsUrl, hlsUrlNow } from '../livestream/hls'
import { streamsRoot } from '../livestream/stream-session'

const logger = createLogger('church-videos')

const TIMEOUT_MS = 10_000

async function opensPlaylist(url: string): Promise<boolean> {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return answer.ok && (await answer.text()).startsWith('#EXTM3U')
  } catch {
    return false
  }
}

/** The folder's video at its new address; null when it has none, or none that opens. */
async function movedVideo(
  localDir: string,
  waiting: VideoFile | undefined,
): Promise<VideoFile | null> {
  const kept = Bun.file(videoFilePathOf(localDir))
  if (!waiting && !(await kept.exists())) return null
  const { video } = waiting ?? ((await kept.json()) as VideoFile)
  // One that runs hears it from its stream session.
  if (video.endedAt === null) return null
  const hlsUrl = await hlsUrlNow(video.hlsUrl)
  if (hlsUrl === video.hlsUrl || !(await opensPlaylist(hlsUrl))) return null
  return {
    video: atHlsUrl(video, hlsUrl),
    isPublished: false,
    isAlone: false,
  }
}

/**
 * The ended videos whose bucket got another public address since they were
 * published, at that address, to publish and check again; only those that
 * open there, so a new mistake never breaks a page that plays. `waiting`:
 * those not published yet, by folder, newer than their file.
 */
export async function findMovedVideos(
  waiting: Map<string, VideoFile>,
): Promise<{ localDir: string; file: VideoFile }[]> {
  const root = streamsRoot()
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const found = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async ({ name }) => {
        const localDir = join(root, name)
        try {
          const file = await movedVideo(localDir, waiting.get(localDir))
          return file && { localDir, file }
        } catch (error) {
          logger.warning(`${name}: its video file is unreadable: ${error}`)
          return null
        }
      }),
  )
  return found.filter((moved) => moved !== null)
}
