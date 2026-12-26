import { withDeletionsMadeHere } from './deletionsMadeHere'
import type { CloudMediaIndex } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('cloud-media')

/** A read this recent answers again; an older one is read anew. */
const FRESH_MS = 10_000
const TIMEOUT_MS = 5_000

/**
 * When a read last failed: for FRESH_MS no other is tried, so a gallery full
 * of files only the church's storage has doesn't wait TIMEOUT_MS for each
 * while the internet is off.
 */
let failedAt = 0

let last: {
  readUrl: string
  at: number
  index: CloudMediaIndex
  /** Its ETag and body, to ask only for a change and keep the same object. */
  etag: string | null
  body: string
} | null = null

/**
 * The church's media index (`<readUrl>/media/index.json`), read again after
 * a few seconds or when `fresh`, with the files this PC just deleted left
 * out (withDeletionsMadeHere). Offline, the last one read, else none. An
 * unchanged index is the same object as before (a 304, or the same body)
 * while no deletion made here waits for it.
 */
export async function readCloudMediaIndex(
  readUrl: string,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<CloudMediaIndex> {
  if (!fresh && last?.readUrl === readUrl && Date.now() - last.at < FRESH_MS) {
    return withDeletionsMadeHere(last.index)
  }
  if (last?.readUrl === readUrl && Date.now() - failedAt < FRESH_MS) {
    return withDeletionsMadeHere(last.index)
  }
  const known = last?.readUrl === readUrl ? last : null
  try {
    const response = await fetch(`${readUrl}/media/index.json`, {
      cache: 'no-cache',
      headers: known?.etag ? { 'If-None-Match': known.etag } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (known && response.status === 304) {
      last = { ...known, at: Date.now() }
    } else if (response.status === 404) {
      last = {
        readUrl,
        at: Date.now(),
        index: known?.body === '' ? known.index : { media: {}, deleted: {} },
        etag: null,
        body: '',
      }
    } else {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body = await response.text()
      const etag = response.headers.get('etag')
      if (known && known.body === body) {
        last = { ...known, at: Date.now(), etag }
      } else {
        const read = JSON.parse(body) as Partial<CloudMediaIndex>
        last = {
          readUrl,
          at: Date.now(),
          index: { media: read.media ?? {}, deleted: read.deleted ?? {} },
          etag,
          body,
        }
      }
    }
  } catch (error) {
    // The error, never the URL: it holds the church's secret path.
    const reason = (error as Error).message.startsWith('HTTP ')
      ? (error as Error).message
      : (error as Error).name
    logger.warning(`Media index unavailable: ${reason}`)
    failedAt = Date.now()
    if (last?.readUrl !== readUrl) {
      last = {
        readUrl,
        at: Date.now(),
        index: { media: {}, deleted: {} },
        etag: null,
        body: '',
      }
    }
  }
  return withDeletionsMadeHere(last.index)
}
