import { createBucket, type PutOptions } from './createBucket'
import type { Bindings } from '../types'

const bytes = (text: string) => new TextEncoder().encode(text)

/** An ETag's form, for a failure message: quoted or not, and its length. */
function describeEtag(etag: string): string {
  const form = /^".*"$/.test(etag) ? 'quoted' : 'bare'
  return `${form}, ${etag.length} chars`
}

/**
 * The conditional writes cloud sync relies on, tried on one bucket: a new
 * key with `If-None-Match: *` is written, the same again is refused (412),
 * a stale `If-Match` is refused, the current one is accepted. Uses one
 * object under `probe/`, deleted afterwards. Returns what went wrong, with
 * the store's status and error code (never the object's key). Every call
 * ends when `signal` aborts; the client retries none of them, and its
 * conditional writes follow putConditionally (read back, never resent blindly).
 */
export async function probeConditionalWrites(
  env: Bindings,
  bucketName: string,
  signal?: AbortSignal
): Promise<string[]> {
  const bucket = createBucket(env, bucketName, { signal, retries: 0 })
  const key = `probe/conditional-writes-${crypto.randomUUID()}.txt`
  const failures: string[] = []
  let refusal = ''
  const options = (condition: Partial<PutOptions>): PutOptions => ({
    contentType: 'text/plain',
    cacheControl: 'no-store',
    onRefused: (status, code) => (refusal = `${status} ${code}`),
    ...condition,
  })
  try {
    const first = await bucket.put(key, bytes('1'), options({ ifNoneMatch: '*' }))
    if (!first) failures.push(`If-None-Match: * refused a new key (${refusal})`)
    if (await bucket.put(key, bytes('2'), options({ ifNoneMatch: '*' }))) {
      failures.push('If-None-Match: * overwrote an existing key')
    }
    if (await bucket.put(key, bytes('3'), options({ ifMatch: '"0000"' }))) {
      failures.push('If-Match accepted a wrong ETag')
    }
    if (first && !(await bucket.put(key, bytes('4'), options({ ifMatch: first })))) {
      failures.push(
        `If-Match refused the current ETag (${refusal}; ETag ${describeEtag(first)})`
      )
    }
  } finally {
    await bucket.delete(key)
  }
  return failures
}

/** The buckets sync writes with conditions: the public one and the state one. */
export function syncBuckets(env: Bindings): string[] {
  return [...new Set([env.S3_BUCKET, env.S3_STATE_BUCKET])].filter(
    (name): name is string => Boolean(name)
  )
}
