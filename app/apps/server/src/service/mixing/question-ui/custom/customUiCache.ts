/** The most compiled components kept; the oldest used goes first. */
const MAX_ENTRIES = 200

/** A compiled component: its frame's HTML, and its classes that make no CSS (for the agent). */
export interface CachedUiFrame {
  html: string
  unknownClasses: string[]
}

const frames = new Map<string, CachedUiFrame>()

/** A compiled component by its hash, kept as the most recently used. */
export function cachedUiFrame(hash: string): CachedUiFrame | undefined {
  const frame = frames.get(hash)
  if (frame === undefined) return undefined
  frames.delete(hash)
  frames.set(hash, frame)
  return frame
}

export function cacheUiFrame(hash: string, frame: CachedUiFrame): void {
  frames.delete(hash)
  frames.set(hash, frame)
  while (frames.size > MAX_ENTRIES) {
    const oldest = frames.keys().next().value
    if (oldest === undefined) break
    frames.delete(oldest)
  }
}
