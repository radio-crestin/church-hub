import type { MediaIndex } from './mediaIndex'

/**
 * The bytes the church's storage holds for it, each content once: its
 * listed files and the uploads handed out and not listed yet.
 */
export function mediaUsage(index: MediaIndex): number {
  const sizes = new Map<string, number>()
  for (const entry of Object.values(index.media)) sizes.set(entry.hash, entry.size)
  for (const [hash, pending] of Object.entries(index.pending)) sizes.set(hash, pending.size)
  return [...sizes.values()].reduce((sum, size) => sum + size, 0)
}
