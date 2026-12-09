import type { CloudMediaIndex } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('cloud-media')

/** A read this recent answers again; an older one is read anew. */
const FRESH_MS = 10_000
const TIMEOUT_MS = 5_000

let last: { readUrl: string; at: number; index: CloudMediaIndex } | null = null

/**
 * The church's media index (`<readUrl>/media/index.json`), read again after
 * a few seconds or when `fresh`. Offline, the last one read, else none.
 */
export async function readCloudMediaIndex(
  readUrl: string,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<CloudMediaIndex> {
  if (!fresh && last?.readUrl === readUrl && Date.now() - last.at < FRESH_MS) {
    return last.index
  }
  try {
    const response = await fetch(`${readUrl}/media/index.json`, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.status === 404) {
      last = { readUrl, at: Date.now(), index: { media: {}, deleted: {} } }
    } else {
      if (!response.ok) throw new Error(`media index ${response.status}`)
      const read = (await response.json()) as Partial<CloudMediaIndex>
      last = {
        readUrl,
        at: Date.now(),
        index: { media: read.media ?? {}, deleted: read.deleted ?? {} },
      }
    }
  } catch (error) {
    logger.warning(`Media index unavailable: ${String(error)}`)
    if (last?.readUrl !== readUrl) {
      last = { readUrl, at: Date.now(), index: { media: {}, deleted: {} } }
    }
  }
  return last.index
}
