import { randomUUID } from 'node:crypto'

import {
  checkPublicReads,
  openPublicly,
  type PublicReads,
} from './checkPublicReads'
import { openBucket } from './openBucket'
import { publicAddresses } from './publicAddresses'
import type { S3Storage } from './types'

/** A store takes a new CORS rule at once, or after a few seconds. */
const CORS_TRIES = 4
const CORS_RETRY_MS = 1500

/** What the public address of a storage that takes writes was found to do. */
export interface PublicAddressCheck {
  reads: PublicReads
  /** With `wrong_address`: the one that opens the files. */
  publicAddress?: string
}

/**
 * Proves the storage takes writes: writes a tiny object under its prefix,
 * then deletes it. Throws with the store's answer when either fails. In
 * between, `openTo` says how pages of `origin` read it, after `allow` was
 * given the chance to let them; when the public address doesn't open it,
 * the likely right ones are tried.
 */
export async function testS3Storage(
  storage: S3Storage,
  openTo: { origin: string; allow: () => Promise<void> },
): Promise<PublicAddressCheck> {
  const bucket = openBucket(storage, '')
  const id = randomUUID()
  const path = `.church-hub-test-${id}.txt`
  const text = `Church Hub connection test ${id}`
  await bucket.write(path, text, { type: 'text/plain' })
  const fileAt = (publicBaseUrl: string) => ({
    url: openBucket({ ...storage, publicBaseUrl }, '').publicUrl(path),
    text,
  })
  try {
    const check = () =>
      checkPublicReads(fileAt(storage.publicBaseUrl), openTo.origin)
    let reads = await check()
    if (reads === 'not_public') {
      const addresses = publicAddresses(storage)
      const answers = await Promise.all(
        addresses.map((address) =>
          openPublicly(fileAt(address), openTo.origin),
        ),
      )
      const publicAddress = addresses.find((_, index) => answers[index])
      return publicAddress
        ? { reads: 'wrong_address', publicAddress }
        : { reads }
    }
    if (reads !== 'no_cors') return { reads }
    await openTo.allow()
    for (let tries = 0; reads === 'no_cors' && tries < CORS_TRIES; tries++) {
      if (tries > 0) await Bun.sleep(CORS_RETRY_MS)
      reads = await check()
    }
    return { reads }
  } finally {
    await bucket.delete(path)
  }
}
