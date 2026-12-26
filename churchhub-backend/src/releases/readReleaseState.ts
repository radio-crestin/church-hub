import type { Bindings } from '../types'
import { createReleaseBucket } from './createReleaseBucket'
import { RELEASE_STATE_KEY, type ReleaseState } from './types'

/** How long an answer is built from the record last read: visitors never make the bucket busier. */
const FRESH_MS = 5_000

interface KnownState {
  state: ReleaseState | null
  etag: string
  readAt: number
}

const known = new Map<string, KnownState>()
const reading = new Map<string, Promise<KnownState>>()

/**
 * The hub's record of the releases, at most 5 s old, read once for however
 * many ask at the same time. While the bucket can't be read, the last record
 * read goes on being served.
 */
export async function readReleaseState(env: Bindings, now = Date.now()): Promise<KnownState> {
  const id = `${env.S3_ENDPOINT}/${env.S3_BUCKET}`
  const last = known.get(id)
  if (last && now - last.readAt < FRESH_MS) return last
  const running = reading.get(id)
  if (running) return running
  const read = (async () => {
    try {
      const found = await createReleaseBucket(env)?.get(RELEASE_STATE_KEY)
      return {
        state: found ? (JSON.parse(found.text) as ReleaseState) : null,
        etag: found?.etag ?? '',
        readAt: now,
      }
    } catch (error) {
      if (!last) throw error
      console.error('[releases] record not read, the last one is served:', (error as Error).message)
      return { ...last, readAt: now }
    }
  })()
  reading.set(id, read)
  try {
    const next = await read
    known.set(id, next)
    return next
  } finally {
    reading.delete(id)
  }
}
