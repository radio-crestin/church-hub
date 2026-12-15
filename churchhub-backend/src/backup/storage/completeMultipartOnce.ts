import { StoreRequestError } from '../../utils/StoreRequestError'

/** Waits before each new try: the store gets a moment to recover. */
const RETRY_DELAYS_MS = [250, 1_000, 3_000]

export interface MultipartCompletion {
  /**
   * One CompleteMultipartUpload, sent once (no client retries): resolves
   * when the store says it is done, throws a StoreRequestError otherwise
   * (404: the upload is gone).
   */
  attempt: () => Promise<void>
  /** The object's size now, or null when it doesn't exist. */
  size: () => Promise<number | null>
  /** What the listed parts add up to: the finished object's size. */
  expectedSize: number
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A try that may have completed without our hearing it: a 5xx, or no answer at all. */
const unknownOutcome = (error: unknown) =>
  !(error instanceof StoreRequestError) || error.status >= 500

const uploadGone = (error: unknown) =>
  error instanceof StoreRequestError && error.status === 404

/** Whether the finished object is in the bucket, at its size; a failed check counts as no. */
async function landed(completion: MultipartCompletion): Promise<boolean> {
  const size = await completion.size().catch(() => null)
  return size === completion.expectedSize
}

/**
 * Completes a multipart upload without resending blindly. A store that
 * fails a completion may have finished it: sent again, it answers
 * NoSuchUpload (the upload became the object), and a backup that is in the
 * bucket reads as failed. So each try goes once; after one whose outcome is
 * unknown, or a NoSuchUpload that follows it, the object is checked: there
 * at the parts' total size is success. Otherwise a 5xx or a 429 is tried
 * again (the upload is still open), and a NoSuchUpload stands.
 */
export async function completeMultipartOnce(completion: MultipartCompletion): Promise<void> {
  let failedBefore = false
  let lastError: unknown
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1])
    try {
      await completion.attempt()
      return
    } catch (error) {
      const busy = error instanceof StoreRequestError && error.status === 429
      const gone = uploadGone(error)
      if (!busy && !unknownOutcome(error) && !(gone && failedBefore)) throw error
      if ((unknownOutcome(error) || gone) && (await landed(completion))) return
      if (gone) throw error
      lastError = error
      failedBefore = true
    }
  }
  throw lastError
}
