export interface ResultCache<Value> {
  get(key: string): Value | undefined
  /** Begins a search: keeps its results, unless the index changed meanwhile. */
  begin(key: string): (value: Value) => void
  clear(): void
}

/**
 * A small least-recently-used cache of search results: typing back over a
 * query (a backspace, the same search again) answers without a lookup.
 * Entries expire after `ttlMs`.
 */
export function createResultCache<Value>(
  maxSize: number,
  ttlMs: number,
): ResultCache<Value> {
  let entries = new Map<string, { value: Value; storedAt: number }>()
  return {
    get(key) {
      const entry = entries.get(key)
      if (!entry) return undefined
      entries.delete(key)
      if (Date.now() - entry.storedAt > ttlMs) return undefined
      entries.set(key, entry)
      return entry.value
    },
    begin(key) {
      const current = entries
      return (value) => {
        current.delete(key)
        if (current.size >= maxSize) {
          const oldest = current.keys().next().value
          if (oldest !== undefined) current.delete(oldest)
        }
        current.set(key, { value, storedAt: Date.now() })
      }
    },
    clear() {
      entries = new Map()
    },
  }
}
