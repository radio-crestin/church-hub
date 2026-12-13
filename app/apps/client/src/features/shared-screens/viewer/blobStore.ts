import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens:blobs')

const CACHE_NAME = 'church-hub-shared-screen-blobs'
/** Fetches of a blob the PC is still uploading are tried again, a while. */
const RETRY_MS = [250, 500, 1000, 2000, 4000]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const cacheKey = (hash: string) => `/__shared-screen-blob/${hash}`

/**
 * The blobs a viewer holds, by content hash: in memory, and in Cache
 * Storage so a reload or a reconnect downloads nothing it had. A blob never
 * changes under its hash, so each is fetched once, ever.
 */
export function createBlobStore(blobUrl: (hash: string) => string | null) {
  const memory = new Map<string, string>()
  const inFlight = new Map<string, Promise<string>>()
  const cache =
    typeof caches === 'undefined'
      ? Promise.resolve(null)
      : caches.open(CACHE_NAME).catch(() => null)

  const keep = (hash: string, text: string) => {
    if (memory.has(hash)) return
    memory.set(hash, text)
    void cache.then((store) =>
      store?.put(cacheKey(hash), new Response(text)).catch(() => {}),
    )
  }

  const download = async (hash: string): Promise<string> => {
    const cached = await (await cache)?.match(cacheKey(hash))
    if (cached) return cached.text()
    const url = blobUrl(hash)
    if (!url) throw new Error(`Blob ${hash} has no source`)
    for (const wait of [0, ...RETRY_MS]) {
      await sleep(wait)
      if (memory.has(hash)) return memory.get(hash) as string
      const response = await relayFetch(url).catch(() => null)
      if (response?.ok) return response.text()
    }
    throw new Error(`Blob ${hash} not found`)
  }

  /** The blob's text: held, cached, or fetched (one fetch for many callers). */
  const get = (hash: string): Promise<string> => {
    const held = memory.get(hash)
    if (held !== undefined) return Promise.resolve(held)
    const pending = inFlight.get(hash)
    if (pending) return pending
    const fetching = download(hash)
      .then((text) => {
        keep(hash, text)
        return text
      })
      .finally(() => inFlight.delete(hash))
    inFlight.set(hash, fetching)
    return fetching
  }

  /** Fetches blobs ahead, one at a time, so they never slow the live ones. */
  const preload = async (hashes: string[]) => {
    for (const hash of hashes) {
      if (memory.has(hash)) continue
      await get(hash).catch((error) => logger.debug('Preload failed', error))
    }
  }

  return {
    put: keep,
    get,
    preload,
    has: (hash: string) => memory.has(hash),
    held: () => [...memory.keys()],
  }
}

export type BlobStore = ReturnType<typeof createBlobStore>
