import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { listOwnerMarkers } from '../owner/ownerIndex'
import type { ChurchState, SyncStore, UserRecord } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { describeChurch, firstSuperAdmin, type MemberChurch } from './describeChurch'
import { memberPrefix } from './memberIndex'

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
  if (state.owner?.googleSub !== account.googleSub) return null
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
  const members = (await store.states.list(prefix)).map((key) =>
    key.slice(prefix.length)
  )
  const owned = await listOwnerMarkers(store, account.email)
  const churches: MemberChurch[] = []
  for (const churchId of new Set([...members, ...owned].filter(Boolean))) {
    const state = (await readChurch(store, churchId))?.state
    const user = state ? memberUser(state, account) : null
    if (state && user) {
      churches.push(describeChurch(state, 'member', user))
    } else if (members.includes(churchId)) {
      await store.states.delete(`${prefix}${churchId}`)
    }
  }
  return churches.sort((a, b) => a.name.localeCompare(b.name))
}
