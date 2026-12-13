import { churchPrefix } from './churchPrefix'
import { mediaKey, readMediaIndex } from './media/mediaIndex'
import type { SyncStore } from './state/ChurchState'
import { readChurch } from './state/readChurch'
import { updateChurch } from './state/updateChurch'

/** Objects deleted per call, so one request stays well under subrequest limits. */
const MAX_DELETES = 500

/**
 * Deletes what is left under the prefixes the church moved away from, so a
 * revoked device that knew one reads nothing there any more. First the
 * media the church lists is checked at its new prefix (copied again when
 * missing), then the old objects go, a bounded number per call; a prefix
 * left empty is forgotten. Called after each path move and on the church's
 * next requests until none is left, so an interrupted cleanup resumes.
 */
export async function clearStalePrefixes(store: SyncStore, churchId: string): Promise<void> {
  const church = await readChurch(store, churchId)
  const stale = church?.state.stalePrefixes ?? []
  if (!church || stale.length === 0) return
  const prefix = churchPrefix(church.state.id, church.state.pathSecret)
  const { index } = await readMediaIndex(store.bucket, prefix)
  const listed = new Set(Object.values(index.media).map((entry) => entry.hash))
  const present = new Set(await store.bucket.list(`${prefix}/media/`))

  let budget = MAX_DELETES
  const cleared: string[] = []
  for (const old of stale) {
    if (budget === 0) break
    const keys = await store.bucket.list(`${old}/`)
    for (const key of keys) {
      const hash = key.slice(`${old}/media/`.length)
      if (key.startsWith(`${old}/media/`) && listed.has(hash) && !present.has(mediaKey(prefix, hash))) {
        await store.bucket.copy(key, mediaKey(prefix, hash))
        present.add(mediaKey(prefix, hash))
      }
    }
    const batch = keys.slice(0, budget)
    for (const key of batch) await store.bucket.delete(key)
    budget -= batch.length
    if (batch.length === keys.length) cleared.push(old)
  }
  if (cleared.length === 0) return
  await updateChurch(store, churchId, async (state) => {
    const left = (state.stalePrefixes ?? []).filter((old) => !cleared.includes(old))
    if (left.length === (state.stalePrefixes ?? []).length) return null
    state.stalePrefixes = left.length > 0 ? left : undefined
    return { next: state, result: null }
  })
}
