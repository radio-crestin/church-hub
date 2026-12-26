import type { BackupBucket } from '../backup/storage/createBackupBucket'
import { FEEDBACK_KEPT_DAYS } from './constants'
import { FEEDBACK_PREFIX } from './feedbackKeys'

const DAY_MS = 24 * 60 * 60 * 1000

/** Deletes feedback, message and picture, past its time; returns how many objects. */
export async function expireFeedback(bucket: BackupBucket, now = Date.now()): Promise<number> {
  const old = (await bucket.list(FEEDBACK_PREFIX)).filter(
    ({ lastModified }) => now - lastModified > FEEDBACK_KEPT_DAYS * DAY_MS
  )
  for (const { key } of old) await bucket.delete(key)
  return old.length
}
