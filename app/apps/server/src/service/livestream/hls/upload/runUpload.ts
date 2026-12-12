import { stepUpload } from './stepUpload'
import type { HlsUpload } from './types'
import { createLogger } from '../../../../utils/logger'

const logger = createLogger('hls-upload')

/** The engine's playlist is read this often (polling works on every OS). */
const POLL_MS = 500
/** The longest wait between tries while S3 keeps failing. */
const MAX_BACKOFF_MS = 10_000

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

/**
 * Runs a stream's upload until everything is in the bucket: a pass every
 * half second; after a failure (S3 down), the next waits longer each time
 * while the segments wait here, then they catch up in order. Never throws.
 * `onPass` hears each pass (and the first, before any).
 */
export async function runUpload(
  upload: HlsUpload,
  onPass: (upload: HlsUpload, error?: unknown) => void,
): Promise<void> {
  onPass(upload)
  while (!upload.done) {
    try {
      await stepUpload(upload)
      // The status tells how the upload is now: a past failure is over.
      upload.failures = 0
      upload.lastError = null
      onPass(upload)
    } catch (error) {
      upload.failures++
      upload.lastError = errorText(error)
      logger.warning(
        `${upload.session.folder}: ${upload.lastError} (try ${upload.failures})`,
      )
      onPass(upload, error)
    }
    if (upload.done) break
    const backoff = POLL_MS * 2 ** upload.failures
    await Bun.sleep(Math.min(backoff, MAX_BACKOFF_MS))
  }
  logger.info(
    `${upload.session.folder}: done, ${upload.uploaded} segments and ${upload.events.length} events`,
  )
}
