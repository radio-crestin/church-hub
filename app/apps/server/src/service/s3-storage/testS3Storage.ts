import { randomUUID } from 'node:crypto'

import { checkPublicReads, type PublicReads } from './checkPublicReads'
import { openBucket } from './openBucket'
import type { S3Storage } from './types'

/** A store takes a new CORS rule at once, or after a few seconds. */
const CORS_TRIES = 4
const CORS_RETRY_MS = 1500

/**
 * Proves the storage takes writes: writes a tiny object under its prefix,
 * then deletes it. Throws with the store's answer when either fails. In
 * between, `openTo` says how pages of `origin` read it, after `allow` was
 * given the chance to let them.
 */
export async function testS3Storage(
  storage: S3Storage,
  openTo: { origin: string; allow: () => Promise<void> },
): Promise<PublicReads> {
  const bucket = openBucket(storage, '')
  const path = `.church-hub-test-${randomUUID()}.txt`
  await bucket.write(path, 'Church Hub connection test', {
    type: 'text/plain',
  })
  try {
    const check = () =>
      checkPublicReads(storage, bucket.publicUrl(path), openTo.origin)
    let reads = await check()
    if (reads !== 'no_cors') return reads
    await openTo.allow()
    for (let tries = 0; reads === 'no_cors' && tries < CORS_TRIES; tries++) {
      if (tries > 0) await Bun.sleep(CORS_RETRY_MS)
      reads = await check()
    }
    return reads
  } finally {
    await bucket.delete(path)
  }
}
