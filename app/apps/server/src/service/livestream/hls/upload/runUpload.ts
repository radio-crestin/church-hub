import { reopenBucket } from './reopenBucket'
import { stepUpload } from './stepUpload'
import type { HlsUpload } from './types'
import { saveUploadProgress } from './uploadProgress'
import { createLogger } from '../../../../utils/logger'

const logger = createLogger('hls-upload')

/** The engine's playlist is read this often (polling works on every OS). */
const POLL_MS = 500
/** The longest wait between tries while S3 keeps failing. */
const MAX_BACKOFF_MS = 10_000

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

/** Runs `work`, logging what it throws: nothing it does may stop the upload. */
function safely(what: string, work: () => void): void {
  try {
    work()
  } catch (error) {
    logger.error(`${what} failed: ${errorText(error)}`)
  }
}

/**
 * Runs a stream's upload until everything is in the bucket: a pass every
 * half second; after a failure (S3 down, a wrong key), it takes keys saved
 * meanwhile and the next try waits longer each time, while the segments
 * wait here, then catch up in order. Never throws. `onPass` hears each
 * pass and each segment.
 */
export async function runUpload(
  upload: HlsUpload,
  onPass: (upload: HlsUpload) => void,
): Promise<void> {
  const report = () => safely('Upload status', () => onPass(upload))
  report()
  // Kept from the start, so a crash before the first segment is finished too.
  await saveUploadProgress(upload).catch((error) =>
    logger.error(`${upload.session.folder}: progress not kept: ${error}`),
  )
  while (!upload.done) {
    try {
      await stepUpload(upload, report)
      // The status tells how the upload is now: a past failure is over.
      upload.failures = 0
      upload.lastError = null
    } catch (error) {
      upload.failures++
      upload.lastError = errorText(error)
      logger.warning(
        `${upload.session.folder}: ${upload.lastError} (try ${upload.failures})`,
      )
      safely('Taking new keys', () => reopenBucket(upload))
    }
    report()
    if (upload.done) break
    const backoff = POLL_MS * 2 ** upload.failures
    await Bun.sleep(Math.min(backoff, MAX_BACKOFF_MS))
  }
  logger.info(
    `${upload.session.folder}: done, ${upload.uploaded} segments and ${upload.events.length} events`,
  )
}
