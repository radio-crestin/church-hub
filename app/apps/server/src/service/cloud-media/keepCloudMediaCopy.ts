import { existsSync } from 'node:fs'

import { type CloudMediaCopy, claimCloudMediaCopy } from './cloudMediaCopy'
import { downloadCloudMedia } from './downloadCloudMedia'
import type { CloudMediaEntry } from './types'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'

const logger = createLogger('cloud-media')

const failed = (id: string) => (error: unknown) =>
  logger.warning(`Copy of ${id} not kept: ${toErrorMessage(error)}`)

/**
 * `body` as the reader gets it, each chunk written to the copy as it
 * passes, at the reader's pace (nothing is held for a slower side). A copy
 * that fails is given up and the reader still gets every byte; a reader
 * that goes away stops the copy (its `.part` resumes later).
 */
function passingThrough(
  id: string,
  entry: CloudMediaEntry,
  body: ReadableStream<Uint8Array>,
  copy: CloudMediaCopy,
): ReadableStream<Uint8Array> {
  const reader = body.getReader()
  let copying: CloudMediaCopy | null = copy
  const giveUp = (error: unknown) => {
    failed(id)(error)
    void copying?.abort()
    copying = null
  }
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const read = await reader.read().catch((error: unknown) => {
        giveUp(error)
        throw error
      })
      if (read.done) {
        controller.close()
        await copying?.finish(entry).catch(failed(id))
        return
      }
      await copying?.write(read.value).catch(giveUp)
      controller.enqueue(read.value)
    },
    async cancel(reason) {
      await copying?.abort()
      copying = null
      await reader.cancel(reason)
    },
  })
}

/**
 * Keeps a copy on this PC of a gallery file served from the church's
 * bucket: a whole file (`body`) is written to the gallery as it streams to
 * the reader (the returned stream); a range (a video playing) leaves the
 * whole file to download behind it. Nothing more when the copy is there
 * already or being written (one writer per file). Returns what the reader
 * gets. In the browser, which keeps no copies, the body as it is
 * (worker/shims).
 */
export function keepCloudMediaCopy(
  id: string,
  entry: CloudMediaEntry & { url: string },
  body: ReadableStream<Uint8Array> | null,
  whole: boolean,
): ReadableStream<Uint8Array> | null {
  if (existsSync(resolveBackgroundMediaPath(id))) return body
  if (!whole || !body) {
    downloadCloudMedia(id, entry, entry.url).catch(failed(id))
    return body
  }
  const copy = claimCloudMediaCopy(id, false)
  return copy ? passingThrough(id, entry, body, copy) : body
}
