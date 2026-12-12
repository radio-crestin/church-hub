import { randomUUID } from 'node:crypto'

import { openBucket } from './openBucket'
import type { S3Storage } from './types'

/**
 * Proves the storage takes writes: writes a tiny object under its prefix,
 * then deletes it. Throws with the store's answer when either fails.
 */
export async function testS3Storage(storage: S3Storage): Promise<void> {
  const bucket = openBucket(storage, '')
  const path = `.church-hub-test-${randomUUID()}.txt`
  await bucket.write(path, 'Church Hub connection test', {
    type: 'text/plain',
  })
  await bucket.delete(path)
}
