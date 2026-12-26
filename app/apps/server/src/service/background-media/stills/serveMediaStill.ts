import { existsSync } from 'node:fs'

import { makeMediaStill } from './makeMediaStill'
import { mediaStillPath } from './mediaStillPath'
import { UnreadableMediaError } from './UnreadableMediaError'
import { createLogger } from '../../../utils/logger'
import { toErrorMessage } from '../../../utils/toErrorMessage'
import { findCloudMedia } from '../../cloud-media/findCloudMedia'
import { BackgroundMediaError } from '../BackgroundMediaError'
import { findLocalBackgroundMedia } from '../findLocalBackgroundMedia'
import { serveMediaFile } from '../serveMediaFile'

const logger = createLogger('background-media')

/** This computer's broken files: not tried again at each visit. */
const unreadable = new Set<string>()

/**
 * A small picture of a gallery file (a video's or an animation's first
 * frame), made once and kept: a page of hundreds of thumbnails, on this
 * computer or on a phone, never loads the files themselves. Throws
 * BackgroundMediaError: 400 a malformed id, 404 `media_unavailable` a file
 * not in the gallery or out of reach now, 404 `still_unavailable` a still
 * this computer couldn't make (the file itself may show), 422
 * `media_unreadable` a broken file.
 */
export async function serveMediaStill(id: string): Promise<Response> {
  const local = await findLocalBackgroundMedia(id)
  const path = mediaStillPath(id)
  if (!existsSync(path)) await make(id, local)
  return serveMediaFile(path, 'image/webp', null, false)
}

async function make(id: string, local: string | null): Promise<void> {
  const broken = new BackgroundMediaError(422, 'This file can’t be read', {
    code: 'media_unreadable',
  })
  if (unreadable.has(id)) throw broken
  const source = local ?? (await findCloudMedia(id))?.url
  if (!source) {
    throw new BackgroundMediaError(404, 'This file is not in the gallery', {
      code: 'media_unavailable',
    })
  }
  try {
    await makeMediaStill(id, source)
  } catch (error) {
    logger.warning(`No still of ${id}: ${toErrorMessage(error)}`)
    // Read from the church's storage, it may be the connection that failed.
    if (local && error instanceof UnreadableMediaError) {
      unreadable.add(id)
      throw broken
    }
    throw new BackgroundMediaError(404, 'No small picture of this file now', {
      code: 'still_unavailable',
    })
  }
}
