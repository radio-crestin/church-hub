import type { BackupBucket } from '../backup/storage/createBackupBucket'
import { messageKey, newFeedbackId, pictureKey } from './feedbackKeys'
import type { FeedbackSubmission, StoredFeedback } from './types'

/**
 * Keeps feedback in the private bucket: the picture first, so a listed
 * message always has the picture it says it has.
 */
export async function storeFeedback(
  bucket: BackupBucket,
  { picture, ...message }: FeedbackSubmission,
  now = Date.now()
): Promise<string> {
  const id = newFeedbackId(now)
  if (picture) {
    await bucket.put(pictureKey(id), JSON.stringify({ picture }), { ifNoneMatch: '*' })
  }
  const stored: StoredFeedback = { ...message, id, sentAt: now, hasPicture: picture !== null }
  await bucket.put(messageKey(id), JSON.stringify(stored), { ifNoneMatch: '*' })
  return id
}
