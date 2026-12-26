import { readCloudMediaIndex } from './readCloudMediaIndex'
import type { CloudMediaIndex } from './types'

/** The gallery opens within this, whatever the internet does. */
const SOON_MS = 1_500

let known: { readUrl: string; index: CloudMediaIndex } | null = null

/**
 * The church's media index for a page that is waiting for it: past SOON_MS
 * the last one read (else none), while the read goes on for the next time.
 */
export async function readCloudMediaIndexSoon(
  readUrl: string,
): Promise<CloudMediaIndex> {
  const read = readCloudMediaIndex(readUrl).then((index) => {
    known = { readUrl, index }
    return index
  })
  const late = new Promise((resolve) => setTimeout(resolve, SOON_MS)).then(
    () =>
      known?.readUrl === readUrl ? known.index : { media: {}, deleted: {} },
  )
  return Promise.race([read, late])
}
