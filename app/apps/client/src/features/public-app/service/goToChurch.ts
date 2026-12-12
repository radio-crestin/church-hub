import { appHomeOf } from './appHome'
import { churchAddressOf } from './churchAddress'
import { activateChurch, listChurchBindings } from './churchBinding'
import { type MemberChurch, openMemberChurch } from './webSignIn'

/**
 * Opens another of the account's churches in this browser: with the device
 * it keeps for it (its database and sign-in stay, so it opens at once), or,
 * the first time, a new device of the account's user there. On `rest` (a
 * page under its address, safeRest-checked), else its home.
 */
export async function goToChurch(
  church: Pick<MemberChurch, 'churchId' | 'name' | 'slug'>,
  rest?: string,
): Promise<void> {
  const kept = listChurchBindings().find(
    (binding) => binding.churchId === church.churchId,
  )
  if (!kept) return openMemberChurch(church, rest)
  activateChurch(kept.churchId)
  window.location.assign(rest ? churchAddressOf(kept, rest) : appHomeOf(kept))
}
