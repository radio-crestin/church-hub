import type { BackupBucket } from '../backup/storage/createBackupBucket'
import { FEEDBACK_PAGE_SIZE } from './constants'
import { MESSAGES_PREFIX } from './feedbackKeys'
import type { StoredFeedback } from './types'

/** One page (from 1) of the messages, newest first, and how many there are in all. */
export async function listFeedback(bucket: BackupBucket, page: number) {
  const objects = await bucket.list(MESSAGES_PREFIX)
  const start = (page - 1) * FEEDBACK_PAGE_SIZE
  const messages = await Promise.all(
    objects.slice(start, start + FEEDBACK_PAGE_SIZE).map(async ({ key }) => {
      const found = await bucket.get(key)
      return found ? (JSON.parse(found.text) as StoredFeedback) : null
    })
  )
  return {
    feedback: messages.filter((message) => message !== null),
    total: objects.length,
    hasMore: objects.length > start + FEEDBACK_PAGE_SIZE,
  }
}
