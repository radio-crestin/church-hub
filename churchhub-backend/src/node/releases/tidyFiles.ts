import { releaseFilePath } from '../../releases/releaseFilePath'
import type { ReleaseState } from '../../releases/types'
import type { ReleaseStore } from './releaseStore'

/** How long a file nothing names any more stays: a download begun with yesterday's answer ends well. */
const UNUSED_MS = 7 * 24 * 60 * 60 * 1000

/** The files a version or the songs name: never removed. */
function namedFiles({ releases, songs }: ReleaseState): Set<string> {
  const files = [...releases.map((release) => release.files), songs].flatMap(Object.values)
  return new Set(files.map(releaseFilePath))
}

/**
 * Removes the stored files nothing has named for a week, so old versions
 * don't grow without end. The record notes when each was first seen unnamed,
 * and forgets it before it is removed.
 */
export async function tidyFiles(store: ReleaseStore, now = Date.now()): Promise<void> {
  const stored = await store.list()
  let expired: string[] = []
  await store.update((state) => {
    const named = namedFiles(state)
    const unnamed = stored.filter((path) => !named.has(path))
    const since = (path: string) => state.unused[path] ?? now
    expired = unnamed.filter((path) => now - since(path) > UNUSED_MS)
    const waiting = unnamed.filter((path) => !expired.includes(path))
    return { ...state, unused: Object.fromEntries(waiting.map((path) => [path, since(path)])) }
  })
  for (const path of expired) {
    await store.remove(path)
    console.log(`[releases] ${path} removed: unused for a week`)
  }
  await store.abortAbandoned(now)
}
