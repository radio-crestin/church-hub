/** The most compiled components kept; the oldest used goes first. */
const MAX_ENTRIES = 200

const frames = new Map<string, string>()

/** A compiled component's frame HTML by its hash, kept as the most recently used. */
export function cachedUiFrame(hash: string): string | undefined {
  const html = frames.get(hash)
  if (html === undefined) return undefined
  frames.delete(hash)
  frames.set(hash, html)
  return html
}

export function cacheUiFrame(hash: string, html: string): void {
  frames.delete(hash)
  frames.set(hash, html)
  while (frames.size > MAX_ENTRIES) {
    const oldest = frames.keys().next().value
    if (oldest === undefined) break
    frames.delete(oldest)
  }
}
