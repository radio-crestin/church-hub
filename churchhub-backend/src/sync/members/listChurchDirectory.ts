import { mapWithLimit } from '../../utils/mapWithLimit'
import type { SyncStore } from '../state/ChurchState'
import { churchSummary, keepChurchSummaries } from './churchSummaries'
import type { MemberChurch } from './describeChurch'
import { foldText } from './foldText'

const STATES_PREFIX = 'sync-state/'
const STATE_SUFFIX = '.bin'
/** A plain page: this many churches. */
export const DIRECTORY_PAGE_SIZE = 50
/** A search looks at this many churches per call, and returns what matched. */
export const DIRECTORY_SEARCH_WINDOW = 500
/** A page none of whose churches were read yet reads in one go. */
const READS_IN_FLIGHT = DIRECTORY_PAGE_SIZE

export interface DirectoryPage {
  churches: MemberChurch[]
  /** Pass back as `cursor` for the next page; null at the end. */
  nextCursor: string | null
}

/**
 * Every church on the service, for a Church Hub super admin, a page at a
 * time in church-id order: one listing names them with their states'
 * ETags, and only the states that changed since this process last read
 * them are read again (churchSummaries). A search looks at a wider window
 * and returns what matched in it.
 */
export async function listChurchDirectory(
  store: SyncStore,
  options: { cursor: string | null; query: string }
): Promise<DirectoryPage> {
  const etags = new Map(
    (await store.states.listWithEtags(STATES_PREFIX))
      .filter(({ key }) => key.endsWith(STATE_SUFFIX))
      .map(({ key, etag }) => [key.slice(STATES_PREFIX.length, -STATE_SUFFIX.length), etag])
  )
  keepChurchSummaries(new Set(etags.keys()))
  const ids = [...etags.keys()].sort()
  const { cursor } = options
  const needle = foldText(options.query.trim())
  const start = cursor ? ids.findIndex((id) => id > cursor) : 0
  const from = start === -1 ? ids.length : start
  const window = ids.slice(
    from,
    from + (needle ? DIRECTORY_SEARCH_WINDOW : DIRECTORY_PAGE_SIZE)
  )
  const found = await mapWithLimit(window, READS_IN_FLIGHT, async (churchId) => {
    const summary = await churchSummary(store, churchId, etags.get(churchId) ?? '')
    return summary && (!needle || summary.searchText.includes(needle)) ? summary.church : null
  })
  const last = window.at(-1)
  return {
    churches: found.filter((church): church is MemberChurch => church !== null),
    nextCursor: last && from + window.length < ids.length ? last : null,
  }
}
