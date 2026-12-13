import { mapWithLimit } from '../../utils/mapWithLimit'
import { endWebSessions } from '../members/webSessionGeneration'
import { memberPrefix } from '../members/memberIndex'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { listOwnerMarkers, removeOwnerMarker } from '../owner/ownerIndex'
import type { SyncStore } from '../state/ChurchState'
import { forgetAccount } from './accountRecord'
import { forgetAccountInChurch } from './forgetAccountInChurch'

const CHURCHES_IN_FLIGHT = 4

/** What deleting an account let go of. */
export interface DeletedAccount {
  churches: number
  devices: number
  ownerships: number
}

/**
 * Deletes a Church Hub account: what is the person's, never what is a
 * church's. Every church it opens or owns lets go of it (its devices,
 * its ownership, a transfer offered to it: forgetAccountInChurch), its
 * email's member and owner markers go (an owner marker stays while the
 * email owns the church through its other account), every session it has
 * ends, and the record kept of it (an Apple account's email) goes. A
 * church that still lists the email on a user marks it again when it
 * next syncs: that list is the church's. The churches,
 * their cloud copies and backups stay, even one nobody else can open now:
 * its admin recovers or deletes it.
 */
export async function deleteAccount(
  store: SyncStore,
  account: OwnerIdentity
): Promise<DeletedAccount> {
  const members = await memberPrefix(store, account.email)
  const [memberKeys, owned] = await Promise.all([
    store.states.list(members),
    listOwnerMarkers(store, account.email),
  ])
  const churchIds = [
    ...new Set([...memberKeys.map((key) => key.slice(members.length)), ...owned]),
  ].filter(Boolean)
  const forgotten = await mapWithLimit(churchIds, CHURCHES_IN_FLIGHT, async (churchId) => ({
    churchId,
    ...(await forgetAccountInChurch(store, churchId, account)),
  }))
  const stillOwned = new Set(
    forgotten.filter((church) => church.emailStillOwns).map((church) => church.churchId)
  )
  await Promise.all([
    ...memberKeys.map((key) => store.states.delete(key)),
    ...owned
      .filter((churchId) => !stillOwned.has(churchId))
      .map((churchId) => removeOwnerMarker(store, account.email, churchId)),
  ])
  await endWebSessions(store, account.subject)
  await forgetAccount(store, account.subject)
  return {
    churches: churchIds.length,
    devices: forgotten.reduce((sum, church) => sum + church.devices, 0),
    ownerships: forgotten.filter((church) => church.ownership).length,
  }
}
