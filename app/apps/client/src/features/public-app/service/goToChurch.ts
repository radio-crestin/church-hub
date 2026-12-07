import { appHomeOf } from './appHome'
import { activateChurch, listChurchBindings } from './churchBinding'
import { type MemberChurch, openMemberChurch } from './webSignIn'

/**
 * Opens another of the account's churches in this browser: with the device
 * it keeps for it (its database and sign-in stay, so it opens at once), or,
 * the first time, a new device of the account's user there.
 */
export async function goToChurch(
  church: Pick<MemberChurch, 'churchId' | 'name' | 'slug'>,
): Promise<void> {
  const kept = listChurchBindings().find(
    (binding) => binding.churchId === church.churchId,
  )
  if (!kept) return openMemberChurch(church)
  activateChurch(kept.churchId)
  window.location.assign(appHomeOf(kept))
}
