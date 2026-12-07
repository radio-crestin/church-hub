import type { ChurchState, SyncStore } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { describeChurch, firstSuperAdmin, type MemberChurch } from './describeChurch'
import { foldText } from './foldText'

/** What the directory shows of a church, and what a search looks in. */
export interface ChurchSummary {
  church: MemberChurch
  searchText: string
}

/**
 * Each church's summary, kept in this process's memory with the ETag of
 * the state it was read from: the directory's listing names every state's
 * current ETag, so only states that changed since are read and decrypted
 * again. Never stale beyond that listing, on one instance or many.
 */
const cache = new Map<string, { etag: string; summary: ChurchSummary }>()

/** What a search looks in: the church's names and place, its id, its owner's and users' emails. */
function summarize(state: ChurchState): ChurchSummary {
  const church = describeChurch(state, 'admin', firstSuperAdmin(state))
  const searchText = foldText(
    [
      church.name,
      church.slug,
      church.city,
      church.country,
      church.churchId,
      state.owner?.email,
      ...state.users.map((user) => user.email),
    ]
      .filter(Boolean)
      .join(' ')
  )
  return { church, searchText }
}

/**
 * The church's summary as a Church Hub super admin sees it, from memory
 * when the state's listed `etag` is the one it was read at; null when the
 * church is gone. An empty `etag` (a store that lists none) always reads.
 */
export async function churchSummary(
  store: SyncStore,
  churchId: string,
  etag: string
): Promise<ChurchSummary | null> {
  const cached = cache.get(churchId)
  if (etag && cached?.etag === etag) return cached.summary
  const state = (await readChurch(store, churchId))?.state
  if (!state) {
    cache.delete(churchId)
    return null
  }
  const summary = summarize(state)
  // Keyed by the listing's ETag (the state may have moved on since: the
  // next listing then names another one, and it is read again).
  if (etag) cache.set(churchId, { etag, summary })
  return summary
}

/** Drops the summaries of churches no longer listed. */
export function keepChurchSummaries(listed: ReadonlySet<string>): void {
  for (const churchId of cache.keys()) {
    if (!listed.has(churchId)) cache.delete(churchId)
  }
}
