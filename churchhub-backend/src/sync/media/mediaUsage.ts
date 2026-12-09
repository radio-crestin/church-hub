import type { MediaIndex } from './mediaIndex'

/** The bytes the church's listed files take: each content once. */
export function mediaUsage(index: MediaIndex): number {
  const sizes = new Map<string, number>()
  for (const entry of Object.values(index.media)) sizes.set(entry.hash, entry.size)
  return [...sizes.values()].reduce((sum, size) => sum + size, 0)
}
