import { mapWithLimit } from '../../utils/mapWithLimit'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { listOwnerMarkers } from '../owner/ownerIndex'
import type { ChurchState, SyncStore, UserRecord } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { describeChurch, firstSuperAdmin, type MemberChurch } from './describeChurch'
import { memberPrefix } from './memberIndex'
import { isOwnedBy } from '../owner/isOwnedBy'

const READS_IN_FLIGHT = 16

/**
 * The user a Google account opens a church as: an active user with its
 * email, else, for the church's owner, its first active super admin.
 * Null: the account is neither.
 */
export function memberUser(
  state: ChurchState,
  account: OwnerIdentity
): UserRecord | null {
  const byEmail = state.users.find(
    (user) => user.isActive && user.email === account.email
  )
  if (byEmail) return byEmail
  if (!isOwnedBy(state.owner, account)) return null
  return firstSuperAdmin(state)
}

/**
 * The churches a Google account may open on the web app: those where it is
 * a user (its email on an active user) and those it owns. Stale member
 * markers (the email was taken off, the user deactivated) are removed.
 */
export async function memberChurches(
  store: SyncStore,
  account: OwnerIdentity
): Promise<MemberChurch[]> {
  const prefix = await memberPrefix(store, account.email)
  const [members, owned] = await Promise.all([
    store.states.list(prefix).then((keys) => keys.map((key) => key.slice(prefix.length))),
    listOwnerMarkers(store, account.email),
  ])
  const ids = [...new Set([...members, ...owned].filter(Boolean))]
  const churches = await mapWithLimit(ids, READS_IN_FLIGHT, async (churchId) => {
    const state = (await readChurch(store, churchId))?.state
    const user = state ? memberUser(state, account) : null
    if (state && user) return describeChurch(state, 'member', user, account)
    if (members.includes(churchId)) await store.states.delete(`${prefix}${churchId}`)
    return null
  })
  return churches
    .filter((church): church is MemberChurch => church !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
}
