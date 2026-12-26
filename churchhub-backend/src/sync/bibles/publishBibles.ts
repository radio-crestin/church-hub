import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { type BibleIndex, bibleIndexKey, bibleKey, type ChurchBible } from './bibleIndex'

export interface PublishBiblesResult {
  /** The files to PUT (`bibles/<hash>`), then publish again to list them. */
  missing: string[]
}

/**
 * The church PC's translations, for its other devices: those whose file is
 * here are listed, and the files of the ones it no longer has go.
 */
export async function publishBibles(
  store: SyncStore,
  church: ChurchState,
  bibles: ChurchBible[]
): Promise<PublishBiblesResult> {
  const prefix = churchPrefix(church.id, church.pathSecret)
  const stored = new Set(await store.bucket.list(`${prefix}/bibles/`))
  const isStored = ({ hash }: ChurchBible) => stored.has(bibleKey(prefix, hash))
  const index: BibleIndex = { version: 1, bibles: bibles.filter(isStored) }
  await store.bucket.put(bibleIndexKey(prefix), new TextEncoder().encode(JSON.stringify(index)), {
    contentType: 'application/json',
    cacheControl: 'no-cache',
  })
  const wanted = new Set(bibles.map(({ hash }) => bibleKey(prefix, hash)))
  for (const key of stored) {
    if (key !== bibleIndexKey(prefix) && !wanted.has(key)) await store.bucket.delete(key)
  }
  return { missing: [...new Set(bibles.filter((bible) => !isStored(bible)).map(({ hash }) => hash))] }
}
