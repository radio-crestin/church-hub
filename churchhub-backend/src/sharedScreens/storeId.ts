const KEY = 'ss:store-id'
/** Read again this often: a flushed store gets a new id. */
const FRESH_MS = 60_000

let cached: { id: string; at: number } | null = null

/**
 * The id of the store the relay keeps blobs in: the same across replicas
 * and restarts while the store keeps its data, new once it lost it (a
 * restart in memory, a flushed Redis). The PC sends its blobs again when it
 * changes.
 */
export async function storeId(kv: KVNamespace): Promise<string> {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.id
  let id = await kv.get(KEY)
  if (!id) {
    id = crypto.randomUUID()
    await kv.put(KEY, id)
  }
  cached = { id, at: Date.now() }
  return id
}
