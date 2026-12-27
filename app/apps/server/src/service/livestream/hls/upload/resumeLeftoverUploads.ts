import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { createHlsUpload } from './createHlsUpload'
import { textChangeOf } from './recordLiveEvent'
import { eventsPathOf } from './saveEvents'
import type { HlsUpload, HlsUploadProgress } from './types'
import { readUploadProgress } from './uploadProgress'
import { createLogger } from '../../../../utils/logger'
import type { LiveEvent } from '../../../live-events'
import { streamsRoot } from '../../stream-session'
import { atHlsUrl } from '../address/atHlsUrl'
import { getHlsConfig } from '../config/getHlsConfig'
import { hlsUrlOf } from '../config/hlsUrlOf'
import type { TextChange } from '../subtitles/types'

const logger = createLogger('hls-upload')

/** The events kept here so far, and the text on screen they tell of. */
async function readLocalEvents(localDir: string) {
  const file = Bun.file(eventsPathOf(localDir))
  const lines = (await file.exists())
    ? (await file.text()).split('\n').filter(Boolean)
    : []
  const textChanges: TextChange[] = []
  for (const line of lines) {
    const change = textChangeOf(JSON.parse(line) as LiveEvent)
    if (textChanges.at(-1)?.text !== change.text) textChanges.push(change)
  }
  return { lines, textChanges }
}

/** Every stream folder whose upload a crash or a restart cut short. */
async function leftovers(): Promise<
  { localDir: string; progress: HlsUploadProgress }[]
> {
  const root = streamsRoot()
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const found = []
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const localDir = join(root, entry.name)
    try {
      const progress = await readUploadProgress(localDir)
      if (progress && !progress.done) found.push({ localDir, progress })
    } catch (error) {
      logger.warning(
        `${entry.name}: its upload progress is unreadable: ${error}`,
      )
    }
  }
  return found
}

/**
 * The uploads to finish at start: each stream folder whose upload didn't,
 * as a stopped stream (what is left, EXT-X-ENDLIST, events.jsonl from the
 * copy here, full.vtt), into the same place in the bucket while HLS & S3
 * is on and points there.
 */
export async function resumeLeftoverUploads(): Promise<HlsUpload[]> {
  const config = getHlsConfig()
  const uploads: HlsUpload[] = []
  for (const { localDir, progress } of await leftovers()) {
    const { endpoint, bucket, pathPrefix } = progress.storage
    const samePlace =
      config?.endpoint === endpoint &&
      config.bucket === bucket &&
      config.pathPrefix === pathPrefix
    if (!config?.isEnabled || !config.secretAccessKey || !samePlace) {
      logger.warning(
        `${progress.session.folder}: not finished, HLS & S3 is off or points elsewhere`,
      )
      continue
    }
    const { lines, textChanges } = await readLocalEvents(localDir)
    logger.info(`${progress.session.folder}: finishing its upload`)
    // At the public address saved now, which may correct the one it had.
    const hlsUrl = hlsUrlOf(config, progress.session.folder)
    uploads.push(
      createHlsUpload(
        { ...atHlsUrl(progress.session, hlsUrl), localDir },
        config,
        hlsUrl,
        {
          progress,
          events: lines,
          textChanges,
        },
      ),
    )
  }
  return uploads
}
