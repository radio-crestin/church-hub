import { downloadCloudMedia } from './downloadCloudMedia'
import type { CloudMediaEntry } from './types'
import {
  isWritingCloudMediaCopy,
  writeCloudMediaCopy,
} from './writeCloudMediaCopy'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'

const logger = createLogger('cloud-media')

/**
 * Keeps a copy on this PC of a gallery file served from the church's
 * bucket: a whole file (`body`) is written to the gallery as it streams to
 * the reader (the returned stream); a range (a video playing) leaves the
 * whole file to download behind it. Returns what the reader gets. In the
 * browser, which keeps no copies, the body as it is (worker/shims).
 */
export function keepCloudMediaCopy(
  id: string,
  entry: CloudMediaEntry & { url: string },
  body: ReadableStream<Uint8Array> | null,
  whole: boolean,
): ReadableStream<Uint8Array> | null {
  const failed = (error: unknown) =>
    logger.warning(`Copy of ${id} not kept: ${toErrorMessage(error)}`)
  if (isWritingCloudMediaCopy(id)) return body
  if (!whole || !body) {
    downloadCloudMedia(id, entry, entry.url).catch(failed)
    return body
  }
  const [reader, copy] = body.tee()
  writeCloudMediaCopy(id, entry, copy, false).catch(failed)
  return reader
}
