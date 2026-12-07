import { mapWithLimit } from '../../utils/mapWithLimit'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { describeChurch, firstSuperAdmin, type MemberChurch } from './describeChurch'

const STATES_PREFIX = 'sync-state/'
const STATE_SUFFIX = '.bin'
/** A plain page: this many churches. */
export const DIRECTORY_PAGE_SIZE = 50
/** A search reads this many states per call, and returns what matched. */
export const DIRECTORY_SEARCH_WINDOW = 500
const READS_IN_FLIGHT = 16

/** Lower case, without diacritics: "Biserica Învierea" finds "invierea". */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** What a search looks in: the church's names and place, its id, its owner's and users' emails. */
function searchText(state: ChurchState, church: MemberChurch): string {
  return foldText(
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
}

export interface DirectoryPage {
  churches: MemberChurch[]
  /** Pass back as `cursor` for the next page; null at the end. */
  nextCursor: string | null
}

/**
 * Every church on the service, for a Church Hub super admin, a page at a
 * time in church-id order: the listing names them without reading them, and
 * only the page's states are read (a search reads a wider window and
 * returns what matched in it). `skip`: churches already listed (the
 * admin's own, as a member).
 */
export async function listChurchDirectory(
  store: SyncStore,
  options: { cursor: string | null; query: string; skip: Set<string> }
): Promise<DirectoryPage> {
  const ids = (await store.states.list(STATES_PREFIX))
    .filter((key) => key.endsWith(STATE_SUFFIX))
    .map((key) => key.slice(STATES_PREFIX.length, -STATE_SUFFIX.length))
    .sort()
  const { cursor, skip } = options
  const needle = foldText(options.query.trim())
  const start = cursor ? ids.findIndex((id) => id > cursor) : 0
  const from = start === -1 ? ids.length : start
  const window = ids.slice(
    from,
    from + (needle ? DIRECTORY_SEARCH_WINDOW : DIRECTORY_PAGE_SIZE)
  )
  const found = await mapWithLimit(
    window.filter((id) => !skip.has(id)),
    READS_IN_FLIGHT,
    async (churchId) => {
      const state = (await readChurch(store, churchId))?.state
      if (!state) return null
      const church = describeChurch(state, 'admin', firstSuperAdmin(state))
      return !needle || searchText(state, church).includes(needle) ? church : null
    }
  )
  const last = window.at(-1)
  return {
    churches: found.filter((church): church is MemberChurch => church !== null),
    nextCursor: last && from + window.length < ids.length ? last : null,
  }
}
